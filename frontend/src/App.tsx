import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { BookingSyncModal } from "./components/common/BookingSyncModal";
import { ToastProvider } from "./components/common/ToastProvider";
import { AppLayout } from "./layouts/AppLayout";
import { CleaningTasksPage } from "./pages/CleaningTasksPage";
import { GuestRequestsPage } from "./pages/GuestRequestsPage";
import { HousekeepingPage } from "./pages/HousekeepingPage";
import { TeamPage } from "./pages/TeamPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

export default function App() {
  const [searchQuery, setSearchQuery] = useState("");
  const [syncOpen, setSyncOpen] = useState(false);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AppLayout
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenSync={() => setSyncOpen(true)}
          >
            <Routes>
              <Route
                path="/"
                element={
                  <HousekeepingPage
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                  />
                }
              />
              <Route path="/requests" element={<GuestRequestsPage />} />
              <Route path="/tasks" element={<CleaningTasksPage />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppLayout>

          <BookingSyncModal open={syncOpen} onClose={() => setSyncOpen(false)} />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
