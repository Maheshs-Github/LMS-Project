
import { useEffect } from "react";
import { useMutation } from "../../hooks/useMutation";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { setUser } from "../../redux/AuthSlice";
import toast from "react-hot-toast";

const GOOGLE_SCRIPT =
  "https://accounts.google.com/gsi/client";

export default function GoogleLoginButton() {
  const { mutate } = useMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;

    const initializeGoogle = () => {
      if (!isMounted || !window.google?.accounts?.id) return;

      window.google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,

        callback: async (response) => {
          try {
            const res = await mutate({
              url: "user/google",
              method: "post",
              body: {
                credential: response.credential,
              },
            });

            const authenticatedUser = res?.data?.User;

            if (!authenticatedUser) {
              throw new Error("Unable to authenticate with Google");
            }

            dispatch(setUser(authenticatedUser));

            toast.success(
              res.message || "Google login successful"
            );

            navigate(`/${authenticatedUser.role}/dashboard`);
          } catch (error) {
            console.error("Google authentication error:", error);

            toast.error(
              error.message || "Google authentication failed"
            );
          }
        },
      });

      const buttonContainer = document.getElementById(
        "google-signin-button"
      );

      if (buttonContainer) {
        buttonContainer.innerHTML = "";

        window.google.accounts.id.renderButton(
          buttonContainer,
          {
            theme: "outline",
            size: "large",
            shape: "rectangular",
            text: "continue_with",
            // width: 320,
          }
        );
      }
    };

    let script = document.querySelector(
      `script[src="${GOOGLE_SCRIPT}"]`
    );

    if (window.google?.accounts?.id) {
      initializeGoogle();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.src = GOOGLE_SCRIPT;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }

      script.addEventListener("load", initializeGoogle);
    }

    return () => {
      isMounted = false;
      script?.removeEventListener("load", initializeGoogle);
    };
  }, [mutate, dispatch, navigate]);

  return (
    <div className="flex w-full">
      <div id="google-signin-button" className="w-full"/>
    </div>
  );
}
