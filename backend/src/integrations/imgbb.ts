export type ImageHost = (image: Blob) => Promise<string>;

export function imgbb(key: string, send = fetch): ImageHost {
  return async (image) => {
    const data = new FormData();
    data.set("key", key);
    data.set("image", image, "image." + image.type.slice(6));
    const response = await send("https://api.imgbb.com/1/upload", {
      method: "POST",
      body: data,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error("Image hosting failed");
    const result = await response.json();
    const url = new URL(result.data.url);
    if (
      result.success !== true ||
      url.origin !== "https://i.ibb.co" ||
      url.username ||
      url.password ||
      url.pathname === "/" ||
      url.href.length > 2048
    )
      throw new Error("Invalid image response");
    return url.href;
  };
}
