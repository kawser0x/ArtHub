const origin = process.env.API_ORIGIN || "http://127.0.0.1:4000";
export default {
  async rewrites() {
    return [{ source: "/api/:path*", destination: origin + "/api/:path*" }];
  },
};
