import { createRoot } from "react-dom/client";

function App() {
  return (
    <main style={{ fontFamily: "system-ui", padding: 24 }}>
      <h1>Hello notes</h1>
      <p>A minimal FeltKit application.</p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
