import { Blocked } from './Blocked'
import { LoginCode } from './LoginCode'

export function Security() {
  return (
    <div className="grid max-w-2xl gap-6">
      <div>
        <h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Security</h1>
        <p className="text-sm muted">Add a second step to your admin login: a 6-digit code from an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator. A stolen password alone then can’t get in.</p>
      </div>

      <LoginCode />

      <p className="text-xs muted">Lost your phone? In Supabase, open Authentication → Users, select your account and remove its MFA factor. Then sign in with your password and set up the code again.</p>
      <Blocked />
    </div>
  )
}
