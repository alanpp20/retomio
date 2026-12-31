import { RecoveryForm } from "@/components/account-security";
export const metadata = {
  title: "Segurança da conta",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <RecoveryForm />;
}
