
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  let videoId = req.query.video_id;

  if (!videoId) {
    return res.status(400).json({ error: "Missing video ID." });
  }

  // Magic Hour jobs have the mh_ prefix.
  if (videoId.startsWith("mh_")) {
    const key = process.env.MAGIC_HOUR_API_KEY;

    if (!key) {
      return res.status(500).json({
        error: "Magic Hour API key is missing."
      });
    }

    const id = videoId.slice(3);

    try {
      const response = await fetch(
        "https://api.magichour.ai/v1/video-projects/" +
          encodeURIComponent(id),
        {
          headers: {
            Authorization: `Bearer ${key}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        return res.status(response.status).json({
          error: data.message || "Magic Hour status check failed."
        });
      }

      const status = (data.status || "").toLowerCase();
      const url = data.downloads?.[0]?.url || null;

      if (status === "error" || status === "canceled") {
        return res.status(200).json({
          status: "failed",
          error: data.error?.message || data.error || "Video failed."
        });
      }

      return res.status(200).json({
        status: status === "complete" ? "completed" : status,
        url
      });

    } catch (error) {
      return res.status(500).json({
        error: "Magic Hour status error: " + error.message
      });
    }
  }

  // Otherwise check Agnes.
  const key = process.env.AGNES_API_KEY;

  if (!key) {
    return res.status(500).json({
      error: "Agnes API key is missing."
    });
  }

  const model = req.query.model || "agnes-video-2.5-flash";

  try {
    const url = new URL("https://apihub.agnes-ai.com/agnesapi");
    url.searchParams.set("video_id", videoId);
    url.searchParams.set("model_name", model);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${key}`
      }
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || "Agnes status check failed."
      });
    }

    return res.status(200).json(data);

  } catch (error) {
    return res.status(500).json({
      error: "Agnes status error."
    });
  }
}
