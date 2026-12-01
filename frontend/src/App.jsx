import React, { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Sidebar, Header, ToastProvider } from "./components/ui";
import Dashboard from "./pages/Dashboard";
import Auctions from "./pages/Auctions";
import AuctionDetail from "./pages/AuctionDetail";
import CreateRFQ from "./pages/CreateRFQ";
import Suppliers from "./pages/Suppliers";
import ActivityLog from "./pages/ActivityLog";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";

function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <div className="min-h-full">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="lg:pl-[240px] min-h-screen flex flex-col">
        <Header onMenu={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1240px] w-full mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/auctions" element={<Auctions />} />
            <Route path="/auctions/new" element={<CreateRFQ />} />
            <Route path="/auctions/:id" element={<AuctionDetail />} />
            <Route path="/suppliers" element={<Suppliers />} />
            <Route path="/activity" element={<ActivityLog />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <footer className="px-6 pb-6 text-xs text-muted max-w-[1240px] w-full mx-auto">
          BidFlow · British Auction engine · Extensions never exceed forced close
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Layout />
      </ToastProvider>
    </BrowserRouter>
  );
}
