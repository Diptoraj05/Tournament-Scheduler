import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { CreateTournamentPage } from './pages/CreateTournamentPage';
import { DashboardPage } from './pages/DashboardPage';
import { FixturesBracketsPage } from './pages/FixturesBracketsPage';
import { FormatSelectionPage } from './pages/FormatSelectionPage';
import { GroupsPage } from './pages/GroupsPage';
import { MatchResultEntryPage } from './pages/MatchResultEntryPage';
import { MatchSchedulePage } from './pages/MatchSchedulePage';
import { ParticipantsPage } from './pages/ParticipantsPage';
import { SeedingPage } from './pages/SeedingPage';
import { SportSelectionPage } from './pages/SportSelectionPage';
import { StandingsPage } from './pages/StandingsPage';
import { TournamentSettingsPage } from './pages/TournamentSettingsPage';
import { TournamentProvider } from './state/TournamentContext';

export function App() {
  return (
    <TournamentProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />

            {/* Phase 3 Implemented Pages */}
            <Route path="/tournaments/new" element={<CreateTournamentPage />} />
            <Route path="/sports" element={<SportSelectionPage />} />
            <Route path="/formats" element={<FormatSelectionPage />} />

            {/* Phase 4 Implemented Pages */}
            <Route path="/participants" element={<ParticipantsPage />} />
            <Route path="/seeding" element={<SeedingPage />} />

            {/* Phase 5 Implemented Pages */}
            <Route path="/brackets" element={<FixturesBracketsPage />} />
            <Route path="/groups" element={<GroupsPage />} />

            {/* Phase 6 Implemented Page */}
            <Route path="/results" element={<MatchResultEntryPage />} />

            {/* Phase 7 Implemented Pages */}
            <Route path="/standings" element={<StandingsPage />} />
            <Route path="/settings" element={<TournamentSettingsPage />} />

            {/* Phase 8 Implemented Page */}
            <Route path="/schedule" element={<MatchSchedulePage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </TournamentProvider>
  );
}

export default App;
