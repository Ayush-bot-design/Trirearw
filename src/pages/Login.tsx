import * as React from "react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Lock, User, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { supabase } from "../lib/supabase";

export function Login() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccessMsg("");

    try {
      // In the new system, we treat username as email if it has an @, or append a default domain
      const email = username.includes('@') ? username : `${username}@triyuga.local`;
      
      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email,
          password: password,
          options: {
            data: {
              full_name: fullName || username,
              role: 'Admin' // Default role for newly registered demo users
            }
          }
        });

        if (signUpError) {
          setError(signUpError.message);
        } else if (data.session) {
          // Attempt to register in public.users to maintain referential integrity with permissions
          const { error: insertErr } = await supabase.from('users').insert([{
            id: data.user?.id,
            username: username,
            password: 'linked_via_auth',
            full_name: fullName || username,
            role: 'Admin'
          }]);
          if (insertErr) console.error("Could not link public user", insertErr);

          // Auto sign-in successful
          await api.addActivityLog({
            action: `${username} created a new account`,
            module: "System",
            time: new Date().toISOString(),
            user: username
          }).catch(err => console.error("Logging failed", err));
          
          navigate("/");
        } else if (data.user) {
          const { error: insertErr } = await supabase.from('users').insert([{
            id: data.user.id,
            username: username,
            password: 'linked_via_auth',
            full_name: fullName || username,
            role: 'Admin'
          }]);
          if (insertErr) console.error("Could not link public user", insertErr);

          setSuccessMsg("Account created! Please confirm your email, or if it's disabled, try signing in now.");
          setIsSignUp(false);
        }
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: email,
          password: password,
        });

        if (signInError) {
          setError(signInError.message);
        } else if (data.session) {
          await api.addActivityLog({
            action: `${username} logged into the system`,
            module: "System",
            time: new Date().toISOString(),
            user: username
          }).catch(err => console.error("Logging failed", err));

          navigate("/");
        }
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center spatial-canvas p-4 relative overflow-hidden">
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-blue-400/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-indigo-400/15 blur-3xl pointer-events-none" />
      
      <Card className="w-full max-w-md relative z-10 glass-modal rounded-3xl">
        <CardHeader className="space-y-1 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-500/12 border border-blue-400/30 flex items-center justify-center mb-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
            <Lock className="text-blue-600 h-6 w-6" />
          </div>
          <CardTitle className="desktop-page-title">Triyuga Classes</CardTitle>
          <CardDescription className="text-slate-500">
            {isSignUp ? "Create a new admin account" : "Enter your credentials to access the portal"}
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="grid gap-4">
            {isSignUp && (
              <div className="grid gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500" htmlFor="fullname">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input 
                    id="fullname" 
                    className="pl-10" 
                    placeholder="John Doe" 
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required 
                  />
                </div>
              </div>
            )}
            <div className="grid gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500" htmlFor="username">Username or Email</label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input 
                  id="username" 
                  className="pl-10" 
                  placeholder={isSignUp ? "newuser@triyuga.local" : "admin"} 
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required 
                />
              </div>
            </div>
            <div className="grid gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500" htmlFor="password">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input 
                  id="password" 
                  className="pl-10" 
                  type="password" 
                  placeholder="••••••••" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required 
                />
              </div>
            </div>
            {error && <p className="text-sm text-rose-600 font-medium">{error}</p>}
            {successMsg && <p className="text-sm text-emerald-600 font-medium">{successMsg}</p>}
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full font-bold rounded-full" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : isSignUp ? "Create Account" : "Sign In"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
