import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./state/authStore";
import { AutoProcessToastProvider } from "./state/autoProcessToastContext";
import Home from "./screens/Home";
import ProcessInbox from "./screens/ProcessInbox";
import Settings from "./screens/Settings";
import Pro from "./screens/Pro";
import Box from "./screens/Box";
import TagBox from "./screens/TagBox";
import AutoSort from "./screens/AutoSort";
import Library from "./screens/Library";
import DocumentViewer from "./screens/DocumentViewer";
import UserNotes from "./screens/UserNotes";

export default function App() {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <div className="app-shell">
        <div className="mx-auto max-w-[560px] px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))] text-center">
          Загрузка...
        </div>
      </div>
    );
  }
  if (!token) {
    return (
      <div className="app-shell">
        <div className="mx-auto max-w-[560px] px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))] text-center">
          Нужно войти
        </div>
      </div>
    );
  }

  return (
    <AutoProcessToastProvider>
      <Routes>
        <Route path="/" element={<Home token={token} />} />
        <Route path="/process" element={<ProcessInbox token={token} />} />
        <Route path="/auto-sort" element={<AutoSort token={token} />} />
        <Route path="/inbox/manual" element={<Navigate to="/process" replace />} />
        <Route path="/settings" element={<Settings token={token} />} />
        <Route path="/pro" element={<Pro token={token} />} />
        <Route path="/library" element={<Library />} />
        <Route path="/my-notes" element={<UserNotes token={token} />} />
        <Route path="/docs/:id" element={<DocumentViewer token={token} />} />
        <Route path="/box/:id" element={<Box token={token} />} />
        <Route path="/box/tag/:tag" element={<TagBox token={token} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AutoProcessToastProvider>
  );
}
