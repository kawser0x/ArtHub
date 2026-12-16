const origin = process.env.API_ORIGIN || "http://127.0.0.1:4000";
export default {
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/api/auth/verify-email",
          has: [{ type: "header", key: "accept", value: ".*text/html.*" }],
          destination: "/verify-email/confirm",
        },
      ],
      afterFiles: [
        { source: "/api/:path*", destination: origin + "/api/:path*" },
      ],
      fallback: [],
    };
  },
};
