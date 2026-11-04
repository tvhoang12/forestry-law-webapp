import React, { useState } from "react";
import { getGoogleAuthUrl, getGithubAuthUrl } from "../api/authApi";

export default function SocialLoginButtons({ actionText = "Đăng nhập", disabled = false, variant = "forestry" }) {
  const [redirecting, setRedirecting] = useState("");

  const handleOAuthLogin = (provider) => {
    if (disabled || redirecting) return;
    setRedirecting(provider);

    // Save current pathname to return after OAuth if desirable
    try {
      localStorage.setItem("oauth_redirect_intended", "/");
    } catch { }

    if (provider === "google") {
      window.location.href = getGoogleAuthUrl();
    } else if (provider === "github") {
      window.location.href = getGithubAuthUrl();
    }
  };

  if (variant === "forestry") {
    return (
      <div className="forestry-oauth-wrapper">
        <div className="forestry-divider">
          <span>HOẶC TIẾP TỤC BẰNG PHƯƠNG THỨC ĐỊNH DANH</span>
        </div>

        <div className="forestry-social-row">
          <button
            type="button"
            className="forestry-social-btn whitespace-nowrap"
            disabled={disabled || Boolean(redirecting)}
            onClick={() => handleOAuthLogin("google")}
            title={`${actionText} qua Google OpenID`}
            aria-label={`${actionText} qua Google OpenID`}
          >
            {redirecting === "google" ? (
              <span className="forestry-social-text font-mono">KẾT NỐI GOOGLE…</span>
            ) : (
              <span className="forestry-social-text font-mono">XÁC THỰC: GOOGLE</span>
            )}
          </button>

          <button
            type="button"
            className="forestry-social-btn whitespace-nowrap"
            disabled={disabled || Boolean(redirecting)}
            onClick={() => handleOAuthLogin("github")}
            title={`${actionText} qua GitHub OAuth`}
            aria-label={`${actionText} qua GitHub OAuth`}
          >
            {redirecting === "github" ? (
              <span className="forestry-social-text font-mono">KẾT NỐI GITHUB…</span>
            ) : (
              <span className="forestry-social-text font-mono">XÁC THỰC: GITHUB</span>
            )}
          </button>
        </div>

        <div className="forestry-security-notice font-mono">
          <span>TIÊU CHUẨN ĐỊNH DANH: OAUTH 2.0 / OPENID CONNECT · BẢO TOÀN DỮ LIỆU</span>
        </div>
      </div>
    );
  }

  return (
    <div className="oauth-container">
      <div className="auth-divider">
        <span>HOẶC {actionText.toUpperCase()} BẰNG ĐỊNH DANH LIÊN KẾT</span>
      </div>
      <div className="oauth-buttons">
        <button
          type="button"
          className="btn-oauth font-mono"
          disabled={disabled || Boolean(redirecting)}
          onClick={() => handleOAuthLogin("google")}
          title={`${actionText} qua Google OpenID`}
          aria-label={`${actionText} qua Google OpenID`}
        >
          {redirecting === "google" ? "ĐANG KẾT NỐI..." : "XÁC THỰC: GOOGLE"}
        </button>

        <button
          type="button"
          className="btn-oauth font-mono"
          disabled={disabled || Boolean(redirecting)}
          onClick={() => handleOAuthLogin("github")}
          title={`${actionText} qua GitHub OAuth`}
          aria-label={`${actionText} qua GitHub OAuth`}
        >
          {redirecting === "github" ? "ĐANG KẾT NỐI..." : "XÁC THỰC: GITHUB"}
        </button>
      </div>

      <div className="oauth-security-notice font-mono">
        <span>TIÊU CHUẨN ĐỊNH DANH: OAUTH 2.0 / OPENID CONNECT</span>
      </div>
    </div>
  );
}
