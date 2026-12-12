import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useMutation } from "../hooks/useMutation";
import BASE_URL from "@/utils/BASE_URL";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { setUser } from "../redux/AuthSlice";
import Seo from "@/components/Seo";
import GoogleLoginButton from "@/components/auth/GoogleLoginButton";
import { Link } from "react-router-dom";

export function Login() {
  const user = useSelector((state) => state.auth.user);
  const [loginData, setLoginData] = useState({
    email: "",
    password: "",
  });
  // const [role, setRole] = useState(null);

  const { mutate } = useMutation();
  const Dispatch = useDispatch();
  const Navigate = useNavigate();
  const handleLoginDataChnage = (e) => {
    setLoginData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };
  const handleLogin = async () => {
    try {
      // const result=loginSchema.safeParse(loginData);
      const res = await mutate({
        url: `user/login`,
        method: "post",
        body: loginData,
      });
      toast.success(res.message || "Logged In Successfully");
      Dispatch(setUser(res?.data?.User));
      setLoginData({
        email: "",
        password: "",
      });
      Navigate(`/${res?.data?.User?.role}/dashboard`);
    } catch (error) {
      console.log("error: ", error);
      toast.error(error.message || "There is been some Error while loggin in ");
    }
  };
  return (
    <Card className="w-full">
      <Seo title="Login" noindex />
      <CardHeader>
        <CardTitle>Login to your account</CardTitle>
        <CardDescription>
          Enter your email below to login to your account
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form>
          <div className="flex flex-col gap-6">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                name="email"
                value={loginData.email}
                onChange={handleLoginDataChnage}
                placeholder="mahesh@gmail.com"
                required
              />
            </div>
            <div className="grid gap-2">
              {/* <div className="flex items-center">
                <Label htmlFor="password">Password</Label>
                <a
                  href="#"
                  className="ml-auto inline-block text-sm underline-offset-4 hover:underline"
                >
                  Forgot your password?
                </a>
              </div> */}
              <div className="grid gap-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  required
                  value={loginData.password}
                  onChange={handleLoginDataChnage}
                />
              </div>
            </div>
          </div>
        </form>
        <Link className="text-blue-400 text-end flex justify-end w-full mt-1 hover:underline" to="/forgot-password">Forgot Password?</Link>
      </CardContent>
      <CardFooter className="flex-col gap-2">
        <Button type="submit" className="w-full" onClick={handleLogin}>
          Login
        </Button>
        <div className="w-full flex items-center gap-3 my-3">
          <div className="flex-1 border-t" />
          <span className="text-sm text-muted-foreground">OR</span>
          <div className="flex-1 border-t" />
        </div>

        <GoogleLoginButton />
      </CardFooter>
    </Card>
  );
}
