export const links = [
  { href: "/", label: "Home" },
  { href: "/browse", label: "Browse artworks" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];
export function dashboardFor(role: unknown) {
  switch (role) {
    case "buyer":
      return { href: "/dashboard/user", label: "Buyer dashboard" };
    case "artist":
      return { href: "/dashboard/artist", label: "Artist dashboard" };
    case "admin":
      return { href: "/dashboard/admin", label: "Admin dashboard" };
    default:
      return null;
  }
}
