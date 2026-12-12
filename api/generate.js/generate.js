
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const key = process.env.AGNES_API_KEY;

  if (!key) {
    return res.status(500).json({
      error: "AGNES_API_KEY is missing in Vercel."
    });
  }

  try {
    const {
      prompt,
      mode = "text",
      image,
      aspect_ratio = "16:9",
      seconds = 5
    } = req.body || {};

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({
        error: "Enter a prompt."
      });
    }

    if (mode === "image" &&
        (!image || !image.startsWith("data:image/"))) {
      return res.status(400).json({
        error: "Upload an image."
      });
    }

    const payload = {
      model: "agnes-video-2.5-flash",
      prompt,
      mode: mode === "image" ? "img2video" : "text",
      seconds: String(seconds),
      size: "720P",
      aspect_ratio,
      n: 1,
      ...(mode === "image" ? { first_frame: image } : {})
    };

    const response = await fetch(
      "https://apihub.agnes-ai.com/v1/videos",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || data.message || "Generation failed."
      });
    }

    return res.status(200).json(data);

  } catch (error) {
    return res.status(500).json({
      error: "Server error. Please try again."
    });
  }
}
