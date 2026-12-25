import { BrowserRouter, Routes, Route } from "react-router-dom";
import { DEALER_ROLES } from "@/domain/constants";
import { Providers } from "@/app/providers";
import { RequireAuth, RequireRole, RequireCan, HomeRedirect } from "@/app/guards";
import { AppLayout } from "@/components/layout/AppLayout";
import LoginPage from "@/features/auth/LoginPage";
import DashboardPage from "@/features/dashboard/DashboardPage";
import ServicesPage from "@/features/services/ServicesPage";
import DealersPage from "@/features/master/DealersPage";
import DealerDetailPage from "@/features/master/DealerDetailPage";
import CataloguePage from "@/features/catalogue/CataloguePage";
import VendorsPage from "@/features/vendors/VendorsPage";
import FinanciersPage from "@/features/financiers/FinanciersPage";
import AccountsPage from "@/features/accounts/AccountsPage";
import PartsPage from "@/features/parts/PartsPage";
import WorkshopPage from "@/features/workshop/WorkshopPage";
import PartsSalesPage from "@/features/parts-sales/PartsSalesPage";
import LoginsPage from "@/features/users/LoginsPage";
import StockPage from "@/features/stock/StockPage";
import EnquiriesPage from "@/features/enquiries/EnquiriesPage";
import CustomersPage from "@/features/customers/CustomersPage";
import BookingsPage from "@/features/bookings/BookingsPage";
import ActivityPage from "@/features/activity/ActivityPage";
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

              <Route element={<RequireRole roles={DEALER_ROLES} />}>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="stock" element={<StockPage />} />
              </Route>
              <Route element={<RequireCan action="enquiries" />}>
                <Route path="enquiries" element={<EnquiriesPage />} />
                <Route path="customers" element={<CustomersPage />} />
              </Route>
              <Route element={<RequireCan action="bookings_view" />}>
                <Route path="bookings" element={<BookingsPage />} />
              </Route>
              <Route element={<RequireCan action="service_calls" />}>
                <Route path="services" element={<ServicesPage />} />
              </Route>
              <Route element={<RequireCan action="workshop_view" />}>
                <Route path="workshop" element={<WorkshopPage />} />
              </Route>
              <Route element={<RequireCan action="parts_view" />}>
                <Route path="parts" element={<PartsPage />} />
              </Route>
              <Route element={<RequireCan action="parts_sales_view" />}>
                <Route path="parts-sales" element={<PartsSalesPage />} />
              </Route>
              <Route element={<RequireCan action="accounts" />}>
                <Route path="accounts" element={<AccountsPage />} />
              </Route>
              <Route element={<RequireCan action="catalogue" />}>
                <Route path="catalogue" element={<CataloguePage />} />
              </Route>
              <Route element={<RequireCan action="settings" />}>
                <Route path="vendors" element={<VendorsPage />} />
                <Route path="financiers" element={<FinanciersPage />} />
                <Route path="logins" element={<LoginsPage />} />
                <Route path="activity" element={<ActivityPage />} />
              </Route>

              <Route path="master" element={<RequireRole roles={["master"]} />}>
                <Route path="dealers" element={<DealersPage />} />
                <Route path="dealers/:dealerId" element={<DealerDetailPage />} />
                <Route path="activity" element={<ActivityPage />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </Providers>
  );
}
