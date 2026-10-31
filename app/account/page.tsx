import { AccountView } from "@/components/account/account-view";

export const metadata = { title: "Your account" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const params = await searchParams;
  const flag = (k: string) => params[k] === "1";
  return (
    <AccountView
      mode={params.mode === "login" ? "login" : "create"}
      reset={flag("reset")}
      linkError={flag("link_error")}
      welcome={flag("welcome")}
    />
  );
}
