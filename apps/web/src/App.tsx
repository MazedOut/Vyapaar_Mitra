// OWNER: Tirth (apps/web). Routes only. Layout and providers live in src/app/.
import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { RequireRole } from './features/auth/RequireRole';
import { Providers } from './app/Providers';
import { CounterSkeleton } from './design/primitives';

const Home = lazy(() => import('./routes/Home'));
const Portal = lazy(() => import('./features/auth/Portal'));
const Users = lazy(() => import('./features/auth/Users'));
const Customers = lazy(() => import('./routes/Customers'));
const Suppliers = lazy(() => import('./routes/Suppliers'));
const PartyLedger = lazy(() => import('./routes/PartyLedger'));
const Today = lazy(() => import('./routes/Today'));
const Analytics = lazy(() => import('./routes/Analytics'));
const Settings = lazy(() => import('./routes/Settings'));
const WelcomePage = lazy(() => import('./features/story/WelcomePage'));
const NotFound = lazy(() => import('./routes/NotFound'));

export default function App() {
  return (
    <Providers>
      <BrowserRouter>
        <RequireRole>
          <Suspense fallback={<CounterSkeleton />}>
            <Routes>
              <Route path="/me/*" element={<Portal />} />
              <Route path="/users" element={<Users />} />
              <Route path="/" element={<Home />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/suppliers" element={<Suppliers />} />
              <Route path="/party" element={<Navigate to="/customers" replace />} />
              <Route path="/party/:id" element={<PartyLedger />} />
              <Route path="/today" element={<Today />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/welcome" element={<WelcomePage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </RequireRole>
      </BrowserRouter>
    </Providers>
  );
}
