import { NavTentang } from "@/components/publik/NavTentang";

export default function TentangLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <NavTentang />
      {children}
    </>
  );
}
