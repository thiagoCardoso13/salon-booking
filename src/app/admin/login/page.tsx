import { Suspense } from "react";
import { adminConfig } from "@/lib/auth";
import { connection } from "next/server";
import { Loading, Shell } from "../../_shell";
import { AdminForm, inputClass } from "../_components";
import { loginAction } from "./actions";

export const metadata = { title: "Owner login", robots: { index: false } };

export default function LoginPage() {
  return (
    <Shell title="Owner login">
      <Suspense fallback={<Loading />}>
        <LoginForm />
      </Suspense>
    </Shell>
  );
}

async function LoginForm() {
  await connection();
  if (!adminConfig()) {
    return (
      <p className="rounded-lg bg-zinc-100 p-4 text-sm dark:bg-zinc-900">
        The admin area is locked because <code>OWNER_PASSWORD</code> and <code>SESSION_SECRET</code> are not set on this server.
      </p>
    );
  }
  return (
    <AdminForm action={loginAction} submit="Log in" className="max-w-sm space-y-4">
      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-medium">
          Password
        </label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </div>
    </AdminForm>
  );
}
