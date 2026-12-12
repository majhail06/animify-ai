
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const {
    prompt,
    mode = "text",
    image,
    aspect_ratio = "16:9",
    seconds = 5
  } = req.body || {};

  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Enter a video prompt." });
  }

  if (!["text", "image"].includes(mode)) {
    return res.status(400).json({ error: "Invalid video mode." });
  }

  if (mode === "image" &&
      (!image || !image.startsWith("data:image/"))) {
    return res.status(400).json({ error: "Upload an image." });
  }

  const duration = Number(seconds);

  if (![5, 8, 10].includes(duration)) {
    return res.status(400).json({ error: "Invalid duration." });
  }

  const errors = [];

  // 1. Try Agnes first.
  if (process.env.AGNES_API_KEY) {
    try {
      const payload = {
        model: "agnes-video-2.5-flash",
        prompt,
        mode: mode === "image" ? "img2video" : "text",
        seconds: String(duration),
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
            Authorization: `Bearer ${process.env.AGNES_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        }
      );

      const data = await response.json();

      if (response.ok) {
        const id = data.video_id || data.id || data.task_id;

        if (id) {
          return res.status(200).json({
            video_id: id,
            provider: "agnes"
          });
        }
      }

      errors.push("Agnes: " +
        (data.error?.message || data.message || "Generation failed."));
    } catch (error) {
      errors.push("Agnes: " + error.message);
    }
  } else {
    errors.push("Agnes API key is missing.");
  }

  // 2. Try Magic Hour as backup.
  const key = process.env.MAGIC_HOUR_API_KEY;

  if (!key) {
    return res.status(502).json({
      error: errors.join(" | ") + " Magic Hour API key is missing."
    });
  }

  try {
    let imagePath;

    if (mode === "image") {
      const match = image.match(/^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/);

      if (!match) {
        return res.status(400).json({
          error: "Use a PNG, JPG or WebP image."
        });
      }

      const mime = match[1];
      const extension = match[2] === "jpeg" ? "jpg" : match[2];
      const bytes = Buffer.from(match[3], "base64");

      // Request a temporary upload URL.
      const uploadResponse = await fetch(
        "https://api.magichour.ai/v1/files/upload-urls",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            items: [{ type: "image", extension }]
          })
        }
      );

      const uploadData = await uploadResponse.json();

      if (!uploadResponse.ok || !uploadData.items?.[0]?.upload_url) {
        throw new Error(
          uploadData.message || "Magic Hour image upload URL failed."
        );
      }

      const uploadItem = uploadData.items[0];

      // Upload the actual image bytes.
      const putResponse = await fetch(uploadItem.upload_url, {
        method: "PUT",
        headers: { "Content-Type": mime },
        body: bytes
      });

      if (!putResponse.ok) {
        throw new Error("Magic Hour image upload failed.");
      }

      imagePath = uploadItem.file_path;
    }

    const endpoint = mode === "image"
      ? "https://api.magichour.ai/v1/image-to-video"
      : "https://api.magichour.ai/v1/text-to-video";

    const magicPayload = {
      name: "Animify AI video",
      model: "ltx-2.5",
      end_seconds: duration,
      resolution: "480p",
      audio: false,
      style: { prompt },
      ...(mode === "text" ? { aspect_ratio } : {}),
      ...(mode === "image"
        ? { assets: { image_file_path: imagePath } }
        : {})
    };

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(magicPayload)
    });

    const data = await response.json();

    if (!response.ok || !data.id) {
      throw new Error(
        data.message || data.error || "Magic Hour generation failed."
      );
    }

    return res.status(200).json({
      video_id: "mh_" + data.id,
      provider: "magichour"
    });

  } catch (error) {
    return res.status(502).json({
      error: errors.join(" | ") +
        " | Magic Hour: " + error.message
    });
  }
}
