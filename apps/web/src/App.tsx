// OWNER: Tirth (apps/web). Routes only. Screens live in routes/, pieces in components/.
import { BrowserRouter, Routes, Route } from 'react-router';
import Home from './routes/Home';
import Customers from './routes/Customers';
import Suppliers from './routes/Suppliers';
import PartyLedger from './routes/PartyLedger';
import Today from './routes/Today';
import Settings from './routes/Settings';
import { NavBar } from './components/NavBar';
import { t } from './i18n/strings';

export default function App() {
  return (
    <BrowserRouter>
      <div className="mx-auto flex h-dvh max-w-md flex-col bg-orange-50">
        <header className="bg-orange-600 p-3 font-bold text-white">{t.appName}</header>
        <main className="flex-1 overflow-hidden">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/suppliers" element={<Suppliers />} />
            <Route path="/party/:id" element={<PartyLedger />} />
            <Route path="/today" element={<Today />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
        <NavBar />
      </div>
    </BrowserRouter>
  );
}
