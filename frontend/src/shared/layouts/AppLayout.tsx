import { Outlet } from "react-router-dom";
import { useAppStore } from "../../store/useAppStore";
import DashboardNavbar from "../components/DashboardNavbar";
import AppSidebar from "../components/AppSidebar";
import MobileDrawer from "../components/MobileDrawer";
import UploadModal from "../components/UploadModal";
import SettingsModal from "../components/SettingsModal";

export default function AppLayout() {
  const { mobileDrawerOpen, setMobileDrawerOpen } = useAppStore();

  return (
    <div className="h-screen w-screen flex bg-bg-primary text-text-secondary overflow-hidden">
      <MobileDrawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
      />

      <AppSidebar />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardNavbar />
        <main className="flex-1 min-w-0 relative overflow-hidden">
          <div className="h-full overflow-y-auto">
            <Outlet />
          </div>
        </main>
      </div>

      <UploadModal />
      <SettingsModal />
    </div>
  );
}
