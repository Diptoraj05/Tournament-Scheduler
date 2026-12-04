"""Comprehensive integration tests for the FastAPI HTTP Bridge + C++ & Python engines."""

import json
import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient

from api_bridge.app import create_app


def _make_players(count: int):
    return [
        {
            "id": i,
            "name": f"Player {i}",
            "type": "PLAYER",
            "ranking": i,
            "rating": 2000 - (i * 50),
            "rankingValue": i,
        }
        for i in range(1, count + 1)
    ]


def _make_teams(count: int):
    return [
        {
            "id": i,
            "name": f"Team {i}",
            "type": "TEAM",
            "memberIds": [i * 10 + 1, i * 10 + 2],
            "rankingValue": 0,
        }
        for i in range(1, count + 1)
    ]


class TestFastApiBridgeIntegration(unittest.TestCase):
    def setUp(self):
        self._tmp_dir = tempfile.TemporaryDirectory()
        self.store_path = Path(self._tmp_dir.name) / "tournaments_store.json"
        self.app = create_app(storage_path=self.store_path)
        self.client = TestClient(self.app)

    def tearDown(self):
        self.client.close()
        self._tmp_dir.cleanup()

    def test_01_health_cors_and_sports_catalog(self):
        res = self.client.get("/api/health", headers={"Origin": "http://localhost:5173"})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["success"])
        self.assertEqual(body["data"]["status"], "ok")
        self.assertEqual(body["data"]["mode"], "fastapi-bridge")
        self.assertTrue(body["data"]["cppEngine"]["available"])
        self.assertTrue(body["data"]["pythonEngine"]["available"])
        self.assertEqual(body["data"]["sportsCount"], 7)

        sports_res = self.client.get("/api/sports")
        self.assertEqual(sports_res.status_code, 200)
        names = [s["sportName"] for s in sports_res.json()["data"]]
        self.assertEqual(len(names), 7)
        for expected in ["Badminton", "Football", "Cricket", "Tennis", "Table Tennis", "Basketball", "Hockey"]:
            self.assertIn(expected, names)

    def test_02_session_crud_without_database(self):
        # Starts empty on clean session
        self.assertEqual(self.client.get("/api/tournaments").json()["data"], [])

        create_res = self.client.post(
            "/api/tournaments",
            json={
                "name": "Session Test Cup",
                "sport": "Badminton",
                "category": "Singles",
                "status": "DRAFT",
                "rules": {"format": "SINGLE_ELIMINATION"},
                "participants": _make_players(4),
                "rounds": [],
                "standings": [],
                "groups": [],
            },
        )
        self.assertEqual(create_res.status_code, 201)
        created = create_res.json()["data"]
        self.assertEqual(created["tournamentId"], 1)
        self.assertEqual(created["rules"]["customRules"]["authoritativeEngine"], "cpp-native")

        listed = self.client.get("/api/tournaments").json()["data"]
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0]["name"], "Session Test Cup")

    def test_03_cpp_single_elimination_bye_and_progression(self):
        create_res = self.client.post(
            "/api/tournaments",
            json={
                "name": "C++ 3-Player SE",
                "sport": "Badminton",
                "category": "Men's Singles",
                "status": "DRAFT",
                "rules": {
                    "format": "SINGLE_ELIMINATION",
                    "matchFormat": "BEST_OF_3",
                    "pointsPerGame": 21,
                    "winBy": 2,
                    "maximumPoints": 30,
                },
                "participants": _make_players(3),
                "rounds": [],
                "standings": [],
                "groups": [],
            },
        )
        t = create_res.json()["data"]

        gen_res = self.client.post("/api/engine/generate", json={"tournament": t})
        self.assertEqual(gen_res.status_code, 200)
        gen_data = gen_res.json()["data"]
        t = gen_data["tournament"]
        self.assertEqual(t["rules"]["customRules"]["authoritativeEngine"], "cpp-native")
        self.assertEqual(len(t["rounds"]), 2)

        # Round 1: 1 BYE match (seed #1) + 1 playable match (2 vs 3)
        r1_matches = t["rounds"][0]["matches"]
        bye_matches = [m for m in r1_matches if m["isBye"]]
        playable = [m for m in r1_matches if not m["isBye"]]
        self.assertEqual(len(bye_matches), 1)
        self.assertEqual(bye_matches[0]["winnerId"], 1)
        self.assertEqual(len(playable), 1)

        # Seed #1 already propagated to Final
        final_match = t["rounds"][1]["matches"][0]
        self.assertEqual(final_match["participant1Id"], 1)
        self.assertEqual(final_match["participant2Id"], -1)

        # Record semifinal via C++ (which invokes Python Badminton validator)
        sf_match = playable[0]
        rec1 = self.client.post(
            "/api/engine/record",
            json={
                "tournament": t,
                "matchId": sf_match["matchId"],
                "scoreData": {"games": [[21, 15], [21, 14]]},
            },
        )
        self.assertEqual(rec1.status_code, 200)
        rec1_data = rec1.json()["data"]
        t = rec1_data["tournament"]
        self.assertEqual(rec1_data["winnerId"], sf_match["participant1Id"])
        # Propagated to Final slot 2
        self.assertEqual(t["rounds"][1]["matches"][0]["participant2Id"], rec1_data["winnerId"])

        # Record Final
        rec2 = self.client.post(
            "/api/engine/record",
            json={
                "tournament": t,
                "matchId": t["rounds"][1]["matches"][0]["matchId"],
                "scoreData": {"games": [[18, 21], [21, 17], [21, 19]]},
            },
        )
        self.assertEqual(rec2.status_code, 200)
        t_final = rec2.json()["data"]["tournament"]
        self.assertEqual(t_final["status"], "COMPLETED")
        self.assertEqual(t_final["rounds"][1]["matches"][0]["winnerId"], 1)

        # C++ SE rejects standings honestly
        st_res = self.client.post("/api/engine/standings", json={"tournament": t_final})
        self.assertEqual(st_res.status_code, 400)
        self.assertEqual(st_res.json()["code"], "UNSUPPORTED_FORMAT")

    def test_04_cpp_round_robin_fixtures_standings_and_draw_guard(self):
        t = {
            "tournamentId": 10,
            "name": "C++ RR League",
            "sport": "Badminton",
            "category": "League",
            "status": "DRAFT",
            "rules": {
                "format": "ROUND_ROBIN",
                "tieBreakMethod": "HEAD_TO_HEAD",
            },
            "participants": _make_players(3),
            "rounds": [],
            "standings": [],
            "groups": [],
        }

        gen = self.client.post("/api/engine/generate", json={"tournament": t})
        self.assertEqual(gen.status_code, 200)
        t = gen.json()["data"]["tournament"]
        self.assertEqual(t["rules"]["customRules"]["authoritativeEngine"], "cpp-native")
        self.assertEqual(len(t["standings"]), 3)

        # Record all non-BYE matches
        for rnd in t["rounds"]:
            for m in rnd["matches"]:
                if m["isBye"] or m["status"] == "COMPLETED":
                    continue
                rec = self.client.post(
                    "/api/engine/record",
                    json={
                        "tournament": t,
                        "matchId": m["matchId"],
                        "scoreData": {"games": [[21, 12], [21, 16]]},
                    },
                )
                self.assertEqual(rec.status_code, 200)
                t = rec.json()["data"]["tournament"]

        st = self.client.post("/api/engine/standings", json={"tournament": t})
        self.assertEqual(st.status_code, 200)
        standings = st.json()["data"]["standings"]
        self.assertGreater(standings[0]["points"], 0)

        # Verify Football draw in C++ ROUND_ROBIN fails honestly rather than fabricating a draw
        rr_football = {
            **t,
            "sport": "Football",
            "rounds": [
                {
                    "roundId": 1,
                    "tournamentId": 10,
                    "roundNumber": 1,
                    "roundName": "Round 1",
                    "bracketType": "ROUND_ROBIN",
                    "matches": [
                        {
                            "matchId": 50,
                            "roundId": 1,
                            "matchNumber": 1,
                            "participant1Id": 1,
                            "participant2Id": 2,
                            "sourceMatch1Id": -1,
                            "sourceMatch2Id": -1,
                            "winnerId": -1,
                            "loserId": -1,
                            "status": "PENDING",
                            "bracketType": "ROUND_ROBIN",
                            "isBye": False,
                            "scoreData": {},
                        }
                    ],
                }
            ],
            "standings": [],
        }
        draw_res = self.client.post(
            "/api/engine/record",
            json={
                "tournament": rr_football,
                "matchId": 50,
                "isDraw": True,
                "scoreData": {"goals1": 1, "goals2": 1},
            },
        )
        self.assertEqual(draw_res.status_code, 400)
        self.assertFalse(draw_res.json()["success"])

    def test_05_python_double_elimination_and_reset_final_cancellation(self):
        t = {
            "tournamentId": 20,
            "name": "Python DE Championship",
            "sport": "Tennis",
            "category": "Singles",
            "status": "DRAFT",
            "rules": {"format": "DOUBLE_ELIMINATION", "allowGrandFinalReset": True},
            "participants": _make_players(4),
            "rounds": [],
            "standings": [],
            "groups": [],
        }
        gen = self.client.post("/api/engine/generate", json={"tournament": t})
        self.assertEqual(gen.status_code, 200)
        t = gen.json()["data"]["tournament"]
        self.assertEqual(t["rules"]["customRules"]["authoritativeEngine"], "python-cli")

        # Complete bracket letting lower ID win every match so WB champ wins Grand Final
        while True:
            playable = [
                m
                for r in t["rounds"]
                for m in r["matches"]
                if not m["isBye"]
                and m["status"] not in ("COMPLETED", "CANCELLED")
                and m["participant1Id"] != -1
                and m["participant2Id"] != -1
            ]
            if not playable:
                break
            m = playable[0]
            score = {"sets": [[6, 4], [6, 3]]} if m["participant1Id"] < m["participant2Id"] else {"sets": [[4, 6], [3, 6]]}
            rec = self.client.post(
                "/api/engine/record",
                json={"tournament": t, "matchId": m["matchId"], "scoreData": score},
            )
            self.assertEqual(rec.status_code, 200)
            t = rec.json()["data"]["tournament"]

        reset_matches = [m for r in t["rounds"] for m in r["matches"] if m["bracketType"] == "RESET_FINAL"]
        self.assertEqual(len(reset_matches), 1)
        self.assertEqual(reset_matches[0]["status"], "CANCELLED")
        self.assertEqual(t["status"], "COMPLETED")

    def test_06_python_swiss_draws_next_round_and_buchholz(self):
        t = {
            "tournamentId": 30,
            "name": "Python Swiss Cup",
            "sport": "Football",
            "category": "League",
            "status": "DRAFT",
            "rules": {
                "format": "SWISS",
                "swissRounds": 3,
                "pointsForWin": 3.0,
                "pointsForDraw": 1.0,
                "pointsForLoss": 0.0,
                "tieBreakMethod": "BUCHHOLZ",
            },
            "participants": _make_teams(4),
            "rounds": [],
            "standings": [],
            "groups": [],
        }
        gen = self.client.post("/api/engine/generate", json={"tournament": t})
        self.assertEqual(gen.status_code, 200)
        t = gen.json()["data"]["tournament"]

        r1_matches = t["rounds"][0]["matches"]
        # Match 1 draw, Match 2 win
        rec1 = self.client.post(
            "/api/engine/record",
            json={"tournament": t, "matchId": r1_matches[0]["matchId"], "scoreData": {"goals1": 1, "goals2": 1}},
        )
        self.assertEqual(rec1.status_code, 200)
        t = rec1.json()["data"]["tournament"]

        rec2 = self.client.post(
            "/api/engine/record",
            json={"tournament": t, "matchId": r1_matches[1]["matchId"], "scoreData": {"goals1": 2, "goals2": 0}},
        )
        self.assertEqual(rec2.status_code, 200)
        t = rec2.json()["data"]["tournament"]

        nxt = self.client.post("/api/engine/generate-next-round", json={"tournament": t})
        self.assertEqual(nxt.status_code, 200)
        nxt_data = nxt.json()["data"]
        self.assertFalse(nxt_data["tournamentFinished"])
        self.assertEqual(nxt_data["round"]["roundNumber"], 2)
        t = nxt_data["tournament"]

        st = self.client.post("/api/engine/standings", json={"tournament": t})
        self.assertEqual(st.status_code, 200)
        self.assertTrue(any("buchholzScore" in s for s in st.json()["data"]["standings"]))

    def test_07_python_group_knockout_qualification_scheduling_and_champion(self):
        t = {
            "tournamentId": 40,
            "name": "Group Knockout Live",
            "sport": "Football",
            "category": "Open",
            "status": "DRAFT",
            "rules": {
                "format": "GROUP_KNOCKOUT",
                "numberOfGroups": 2,
                "qualifiersPerGroup": 2,
                "tieBreakMethod": "POINT_DIFFERENCE",
                "pointsForWin": 3.0,
                "pointsForDraw": 1.0,
                "pointsForLoss": 0.0,
            },
            "participants": _make_teams(6),
            "rounds": [],
            "standings": [],
            "groups": [],
        }
        gen = self.client.post("/api/engine/generate", json={"tournament": t})
        self.assertEqual(gen.status_code, 200)
        t = gen.json()["data"]["tournament"]
        self.assertEqual(len(t["groups"]), 2)
        self.assertEqual(len(t["rounds"]), 0)

        # Verify GROUP_KNOCKOUT scheduling fix: group stage matches ARE scheduled!
        sched_res = self.client.post(
            "/api/engine/schedule",
            json={
                "tournament": t,
                "venues": [
                    {"venueId": 1, "name": "Pitch 1", "courtNumber": 1, "dailyStartTime": "09:00:00", "dailyEndTime": "18:00:00"},
                    {"venueId": 2, "name": "Pitch 2", "courtNumber": 2, "dailyStartTime": "09:00:00", "dailyEndTime": "18:00:00"},
                ],
                "rules": {
                    "matchDurationMinutes": 90,
                    "changeoverMinutes": 15,
                    "minRestMinutes": 60,
                    "tournamentStart": "2026-12-10T09:00:00",
                    "schedulingStrategy": "PARALLEL",
                    "allowMultiDay": True,
                },
            },
        )
        self.assertEqual(sched_res.status_code, 200)
        sr = sched_res.json()["data"]["scheduleResult"]
        # 2 groups of 3 teams -> 3 real matches per group = 6 non-BYE scheduled matches + 0 BYEs in unscheduled
        self.assertEqual(len(sr["scheduledMatches"]), 6)
        self.assertEqual(len(sr["unscheduledMatches"]), 0)

        # Complete all group matches (include a draw in match 1)
        group_matches = [
            m
            for g in t["groups"]
            for r in g["rounds"]
            for m in r["matches"]
            if m["status"] != "COMPLETED" and m["participant1Id"] != -1 and m["participant2Id"] != -1
        ]
        for idx, gm in enumerate(group_matches):
            score = {"goals1": 1, "goals2": 1} if idx == 0 else {"goals1": 2, "goals2": 0}
            rec = self.client.post(
                "/api/engine/record",
                json={"tournament": t, "matchId": gm["matchId"], "scoreData": score},
            )
            self.assertEqual(rec.status_code, 200)
            t = rec.json()["data"]["tournament"]

        # Automatic knockout stage populated once group stage completes
        self.assertGreaterEqual(len(t["rounds"]), 2)

        # Play knockout matches to completion (no draws allowed in knockout)
        while True:
            ko_playable = [
                m
                for r in t["rounds"]
                for m in r["matches"]
                if m["status"] != "COMPLETED" and m["participant1Id"] != -1 and m["participant2Id"] != -1
            ]
            if not ko_playable:
                break
            km = ko_playable[0]
            rec = self.client.post(
                "/api/engine/record",
                json={"tournament": t, "matchId": km["matchId"], "scoreData": {"goals1": 3, "goals2": 1}},
            )
            self.assertEqual(rec.status_code, 200)
            t = rec.json()["data"]["tournament"]

        self.assertNotEqual(t["rounds"][-1]["matches"][0]["winnerId"], -1)

    def test_08_all_seven_sport_validations_and_errors(self):
        cases = [
            ("Badminton", {"games": [{"score1": 21, "score2": 18}, {"score1": 21, "score2": 16}]}, False),
            ("Football", {"goals1": 1, "goals2": 1, "penalties": [5, 4]}, False),
            ("Cricket", {"innings1": {"runs": 160, "wickets": 6, "overs": 20}, "innings2": {"runs": 152, "wickets": 8, "overs": 20}}, False),
            ("Tennis", {"sets": [{"g1": 6, "g2": 4}, {"g1": 7, "g2": 6}]}, False),
            ("Table Tennis", {"games": [{"s1": 11, "s2": 9}, {"s1": 12, "s2": 10}, {"s1": 11, "s2": 7}]}, False),
            ("Basketball", {"points1": 92, "points2": 88}, False),
            ("Hockey", {"goals1": 2, "goals2": 2}, True),
        ]
        for sport, score, allow_draws in cases:
            res = self.client.post(
                "/api/engine/validate-score",
                json={
                    "sportName": sport,
                    "participant1Id": 1,
                    "participant2Id": 2,
                    "scoreData": score,
                    "allowDraws": allow_draws,
                },
            )
            self.assertEqual(res.status_code, 200, f"Failed for {sport}: {res.text}")
            self.assertTrue(res.json()["data"]["isValid"])

        # Invalid basketball tie & unknown sport error handling
        bad_bb = self.client.post(
            "/api/engine/validate-score",
            json={
                "sportName": "Basketball",
                "participant1Id": 1,
                "participant2Id": 2,
                "scoreData": {"points1": 80, "points2": 80},
                "allowDraws": False,
            },
        )
        self.assertEqual(bad_bb.status_code, 400)
        self.assertEqual(bad_bb.json()["code"], "SCORE_VALIDATION_FAILED")

        bad_sport = self.client.post(
            "/api/tournaments",
            json={
                "name": "Invalid Sport",
                "sport": "Curling",
                "category": "Open",
                "rules": {"format": "SINGLE_ELIMINATION"},
                "participants": [],
            },
        )
        self.assertEqual(bad_sport.status_code, 400)
        self.assertEqual(bad_sport.json()["code"], "UNKNOWN_SPORT")

    def test_09_schedule_conflict_detection(self):
        t = {
            "tournamentId": 50,
            "name": "Conflict Check Event",
            "sport": "Badminton",
            "category": "Singles",
            "status": "ONGOING",
            "rules": {"format": "SINGLE_ELIMINATION"},
            "participants": _make_players(2),
            "rounds": [
                {
                    "roundId": 1,
                    "tournamentId": 50,
                    "roundNumber": 1,
                    "roundName": "Round 1",
                    "bracketType": "MAIN",
                    "matches": [
                        {
                            "matchId": 1,
                            "roundId": 1,
                            "matchNumber": 1,
                            "participant1Id": 1,
                            "participant2Id": 2,
                            "sourceMatch1Id": -1,
                            "sourceMatch2Id": -1,
                            "winnerId": -1,
                            "loserId": -1,
                            "status": "SCHEDULED",
                            "bracketType": "MAIN",
                            "isBye": False,
                            "scoreData": {},
                        }
                    ],
                }
            ],
            "standings": [],
            "groups": [],
        }
        # Match requires 45m, venue only open 30m -> unscheduled + conflict report
        res = self.client.post(
            "/api/engine/schedule",
            json={
                "tournament": t,
                "venues": [
                    {"venueId": 1, "name": "Short Court", "courtNumber": 1, "dailyStartTime": "09:00:00", "dailyEndTime": "09:30:00"}
                ],
                "rules": {
                    "matchDurationMinutes": 45,
                    "tournamentStart": "2026-12-10T09:00:00",
                    "schedulingStrategy": "SEQUENTIAL",
                    "allowMultiDay": False,
                },
            },
        )
        self.assertEqual(res.status_code, 200)
        sr = res.json()["data"]["scheduleResult"]
        self.assertEqual(len(sr["scheduledMatches"]), 0)
        self.assertEqual(len(sr["unscheduledMatches"]), 1)
        self.assertGreaterEqual(len(sr["conflicts"]), 1)

    def test_10_persistent_storage_across_restarts_multiple_tournaments_and_delete(self):
        # Create two tournaments (SE via C++ & GK via Python), generate, record, schedule
        r1 = self.client.post(
            "/api/tournaments",
            json={
                "name": "Persisted SE",
                "sport": "Badminton",
                "category": "Singles",
                "status": "DRAFT",
                "rules": {"format": "SINGLE_ELIMINATION"},
                "participants": _make_players(4),
                "rounds": [],
                "standings": [],
                "groups": [],
            },
        )
        t1 = r1.json()["data"]
        t1 = self.client.post("/api/engine/generate", json={"tournament": t1}).json()["data"]["tournament"]
        sf1 = t1["rounds"][0]["matches"][0]
        t1 = self.client.post(
            "/api/engine/record",
            json={"tournament": t1, "matchId": sf1["matchId"], "scoreData": {"games": [[21, 14], [21, 15]]}},
        ).json()["data"]["tournament"]

        self.client.post(
            "/api/engine/schedule",
            json={
                "tournament": t1,
                "venues": [{"venueId": 1, "name": "Hall 1", "courtNumber": 1, "dailyStartTime": "09:00:00", "dailyEndTime": "18:00:00"}],
                "rules": {"matchDurationMinutes": 45, "tournamentStart": "2026-12-10T09:00:00", "schedulingStrategy": "PARALLEL"},
            },
        )

        r2 = self.client.post(
            "/api/tournaments",
            json={
                "name": "Persisted Swiss",
                "sport": "Football",
                "category": "Open",
                "status": "DRAFT",
                "rules": {"format": "SWISS", "swissRounds": 2, "pointsForWin": 3.0, "pointsForDraw": 1.0},
                "participants": _make_teams(4),
                "rounds": [],
                "standings": [],
                "groups": [],
            },
        )
        t2 = r2.json()["data"]
        t2 = self.client.post("/api/engine/generate", json={"tournament": t2}).json()["data"]["tournament"]

        # Simulate FastAPI process restart using the exact same JSON store path
        self.client.close()
        app_restarted = create_app(storage_path=self.store_path)
        client2 = TestClient(app_restarted)
        try:
            loaded = client2.get("/api/tournaments").json()["data"]
            self.assertEqual(len(loaded), 2)
            loaded_t1 = next(item for item in loaded if item["tournamentId"] == t1["tournamentId"])
            self.assertEqual(loaded_t1["rounds"][1]["matches"][0]["participant1Id"], sf1["participant1Id"])

            schedules = client2.get("/api/schedules").json()["data"]
            self.assertIn(str(t1["tournamentId"]), schedules)
            self.assertTrue(len(schedules[str(t1["tournamentId"])]["scheduleResult"]["scheduledMatches"]) >= 1)

            # Regenerating fixtures clears stale scheduleResult on disk while preserving venues/rules
            client2.post("/api/engine/generate", json={"tournament": loaded_t1})
            schedules_after_regen = client2.get("/api/schedules").json()["data"]
            self.assertIsNone(schedules_after_regen[str(t1["tournamentId"])]["scheduleResult"])

            # Next auto-allocated tournamentId stays strictly monotonic after restart
            t3 = client2.post(
                "/api/tournaments",
                json={
                    "name": "Post-Restart ID Check",
                    "sport": "Tennis",
                    "category": "Singles",
                    "rules": {"format": "SINGLE_ELIMINATION"},
                    "participants": [],
                },
            ).json()["data"]
            self.assertEqual(t3["tournamentId"], 3)

            # Deleting t1 removes both tournament and associated scheduling workspace
            del_res = client2.delete(f"/api/tournaments/{t1['tournamentId']}")
            self.assertEqual(del_res.status_code, 200)
            after_del_t = client2.get("/api/tournaments").json()["data"]
            self.assertFalse(any(item["tournamentId"] == t1["tournamentId"] for item in after_del_t))
            after_del_s = client2.get("/api/schedules").json()["data"]
            self.assertNotIn(str(t1["tournamentId"]), after_del_s)
        finally:
            client2.close()

    def test_11_corrupted_and_empty_storage_recovery(self):
        corrupt_path = Path(self._tmp_dir.name) / "corrupt_store.json"
        corrupt_path.write_text("{ invalid json truncated...", encoding="utf-8")

        app_recovered = create_app(storage_path=corrupt_path)
        client_rec = TestClient(app_recovered)
        try:
            health = client_rec.get("/api/health").json()["data"]
            self.assertEqual(health["status"], "ok")
            self.assertTrue(health["storage"]["recoveredFromCorruption"])
            self.assertIsNotNone(health["storage"]["warning"])
            self.assertEqual(client_rec.get("/api/tournaments").json()["data"], [])

            # Quarantined backup created and store accepts fresh writes cleanly
            quarantined = list(Path(self._tmp_dir.name).glob("corrupt_store.corrupt.*.json"))
            self.assertEqual(len(quarantined), 1)
            post = client_rec.post(
                "/api/tournaments",
                json={
                    "name": "Clean After Recovery",
                    "sport": "Basketball",
                    "category": "5v5",
                    "rules": {"format": "SINGLE_ELIMINATION"},
                    "participants": _make_teams(2),
                },
            )
            self.assertEqual(post.status_code, 201)
            self.assertEqual(len(client_rec.get("/api/tournaments").json()["data"]), 1)
        finally:
            client_rec.close()

    def test_12_engine_parity_error_codes_for_unsupported_rules_and_bad_scores(self):
        # 1. C++ Round Robin rejects BUCHHOLZ tie-breaker with explicit UNSUPPORTED_TIEBREAK
        rr_buchholz = {
            "tournamentId": 88,
            "name": "Buchholz RR",
            "sport": "Badminton",
            "category": "Open",
            "status": "DRAFT",
            "rules": {"format": "ROUND_ROBIN", "tieBreakMethod": "BUCHHOLZ"},
            "participants": _make_players(3),
            "rounds": [],
            "standings": [],
            "groups": [],
        }
        res_tb = self.client.post("/api/engine/generate", json={"tournament": rr_buchholz})
        self.assertEqual(res_tb.status_code, 400)
        self.assertEqual(res_tb.json()["code"], "UNSUPPORTED_TIEBREAK")

        # 2. C++ Single Elimination rejects incomplete score with diagnostic SCORE_VALIDATION_FAILED
        se = {
            "tournamentId": 89,
            "name": "Score Diag SE",
            "sport": "Badminton",
            "category": "Open",
            "status": "DRAFT",
            "rules": {"format": "SINGLE_ELIMINATION"},
            "participants": _make_players(2),
            "rounds": [],
            "standings": [],
            "groups": [],
        }
        se = self.client.post("/api/engine/generate", json={"tournament": se}).json()["data"]["tournament"]
        m_id = se["rounds"][0]["matches"][0]["matchId"]
        bad_rec = self.client.post(
            "/api/engine/record",
            json={"tournament": se, "matchId": m_id, "scoreData": {"games": [[20, 20]]}},
        )
        self.assertEqual(bad_rec.status_code, 400)
        self.assertEqual(bad_rec.json()["code"], "SCORE_VALIDATION_FAILED")

        # 3. C++ Round Robin draw returns DRAW_NOT_SUPPORTED
        rr_fb = {
            "tournamentId": 90,
            "name": "RR FB Draw",
            "sport": "Football",
            "category": "Open",
            "status": "DRAFT",
            "rules": {"format": "ROUND_ROBIN"},
            "participants": _make_teams(2),
            "rounds": [],
            "standings": [],
            "groups": [],
        }
        rr_fb = self.client.post("/api/engine/generate", json={"tournament": rr_fb}).json()["data"]["tournament"]
        rr_m = rr_fb["rounds"][0]["matches"][0]
        draw_rr = self.client.post(
            "/api/engine/record",
            json={"tournament": rr_fb, "matchId": rr_m["matchId"], "scoreData": {"goals1": 1, "goals2": 1}},
        )
        self.assertEqual(draw_rr.status_code, 400)
        self.assertEqual(draw_rr.json()["code"], "DRAW_NOT_SUPPORTED")


if __name__ == "__main__":
    unittest.main()
