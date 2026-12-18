import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Providers } from "@/app/providers";
import { RequireAuth, RequireRole, HomeRedirect } from "@/app/guards";
import { AppLayout } from "@/components/layout/AppLayout";
import LoginPage from "@/features/auth/LoginPage";
import DashboardPage from "@/features/dashboard/DashboardPage";
import DealersPage from "@/features/master/DealersPage";
import DealerDetailPage from "@/features/master/DealerDetailPage";
import CataloguePage from "@/features/catalogue/CataloguePage";
import VendorsPage from "@/features/vendors/VendorsPage";
import FinanciersPage from "@/features/financiers/FinanciersPage";
import UsersPage from "@/features/users/UsersPage";
import Placeholder from "@/pages/Placeholder";
import NotFound from "@/pages/NotFound";
import ComponentGallery from "@/pages/ComponentGallery";

export default function App() {
  return (
    <Providers>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          {/* Component gallery for design review. Remove or hide before the first release. */}
          <Route path="/ui" element={<div className="min-h-screen px-4 py-7 sm:px-8"><ComponentGallery /></div>} />

          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route index element={<HomeRedirect />} />

              <Route element={<RequireRole roles={["admin", "executive"]} />}>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="enquiries" element={<Placeholder title="Enquiries" description="Customers, enquiries and follow-ups." />} />
                <Route path="bookings" element={<Placeholder title="Bookings" description="Bookings, blocking vehicles and retail." />} />
                <Route path="stock" element={<Placeholder title="Vehicle stock" description="Every vehicle in the showroom, with its status." />} />
                <Route path="customers" element={<Placeholder title="Customers" description="Customer profiles with their vehicles and history." />} />
                <Route path="services" element={<Placeholder title="Services" description="Service schedules and service follow-ups." />} />
                <Route path="catalogue" element={<CataloguePage />} />
              </Route>

              <Route element={<RequireRole roles={["admin"]} />}>
                <Route path="vendors" element={<VendorsPage />} />
                <Route path="financiers" element={<FinanciersPage />} />
                <Route path="users" element={<UsersPage />} />
                <Route path="activity" element={<Placeholder title="Activity log" description="Everything that happened in your dealership." />} />
              </Route>

              <Route path="master" element={<RequireRole roles={["master"]} />}>
                <Route path="dealers" element={<DealersPage />} />
                <Route path="dealers/:dealerId" element={<DealerDetailPage />} />
                <Route path="activity" element={<Placeholder title="Activity log" description="Activity across all dealers." />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </Providers>
  );
}
