import Brand from "../../components/layout/Brand";
import "./auth.css";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="auth-page">
      <Brand />
      <div className="auth-panel">{children}</div>
    </main>
  );
}
