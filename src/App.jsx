import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import VehicleStock from "@/pages/VehicleStock";
import Placeholder from "@/pages/Placeholder";
import ComponentGallery from "@/pages/ComponentGallery";
import { Toaster } from "@/components/ui/toaster";

export default function App() {
  return (
    <BrowserRouter>
      <Toaster />
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Placeholder title="Dashboard" />} />
          <Route path="stock" element={<VehicleStock />} />
          <Route path="bookings" element={<Placeholder title="Sales & bookings" />} />
          <Route path="deliveries" element={<Placeholder title="Deliveries" />} />
          <Route path="customers" element={<Placeholder title="Customers" />} />
          <Route path="reports" element={<Placeholder title="Reports" />} />
          <Route path="settings" element={<Placeholder title="Settings" />} />
          {/* Component gallery for design review. Remove or hide before the first release. */}
          <Route path="ui" element={<ComponentGallery />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
