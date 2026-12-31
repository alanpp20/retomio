import { AuthForm } from "@/components/public";
export const metadata = {
  title: "Cadastro",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <AuthForm signup />;
}
