import React from "react";

export default function AppShell(props: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="safe">
      <div className="topbar">
        <h1 className="h1">{props.title}</h1>
        {props.right}
      </div>
      {props.children}
    </div>
  );
}
