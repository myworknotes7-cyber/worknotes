import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import Home from "./screens/Home";
import ProcessInbox from "./screens/ProcessInbox";
import ManualInbox from "./screens/ManualInbox";
import Settings from "./screens/Settings";
import Pro from "./screens/Pro";
import Box from "./screens/Box";
import TagBox from "./screens/TagBox";

import { useAuth } from "./state/authStore";

export default function App() {
  const { token } = useAuth();

  // Если токена нет — отправляем в Settings
  if (!token) {
    return (
      <Routes>
        <Route path="/settings" element={<Settings token={token ?? ""} />} />
        <Route path="*" element={<Navigate to="/settings" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<Home token={token} />} />
      <Route path="/process" element={<ProcessInbox token={token} />} />
      <Route path="/manual" element={<ManualInbox token={token} />} />

      <Route path="/box/:boxId" element={<Box token={token} />} />
      <Route path="/tag/:tag" element={<TagBox token={token} />} />

      <Route path="/settings" element={<Settings token={token} />} />
      <Route path="/pro" element={<Pro token={token} />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
