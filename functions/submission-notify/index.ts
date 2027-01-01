const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const projectUrl = Deno.env.get("SUPABASE_URL"), anonKey = Deno.env.get("SUPABASE_ANON_KEY"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const mailKey = Deno.env.get("RESEND_API_KEY"), fromEmail = Deno.env.get("FROM_EMAIL");
  if (!token || !projectUrl || !anonKey || !serviceKey) return respond({ error: "Notification service is not configured." }, 503);
  if (!mailKey || !fromEmail) return respond({ error: "Email delivery needs a Resend API key and verified sender address." }, 503);
  const userResponse = await fetch(projectUrl + "/auth/v1/user", { headers: { apikey: anonKey, Authorization: "Bearer " + token } });
  if (!userResponse.ok) return respond({ error: "Sign in again before sending a notification." }, 401);
  const adminResponse = await fetch(projectUrl + "/rest/v1/rpc/is_pixelvault_admin", { method: "POST", headers: { apikey: anonKey, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "{}" });
  if (!adminResponse.ok || await adminResponse.json() !== true) return respond({ error: "Only the PixelVault developer can send review notifications." }, 403);
  const payload = await request.json().catch(() => ({})), id = Number(payload.submission_id);
  if (!Number.isSafeInteger(id) || id < 1) return respond({ error: "A valid submission ID is required." }, 400);
  const response = await fetch(projectUrl + "/rest/v1/pixelvault_game_submissions?id=eq." + id + "&select=title,status,submitter_email", { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey } });
  if (!response.ok) return respond({ error: "Could not load the submission." }, 500);
  const submission = (await response.json())[0];
  if (!submission) return respond({ error: "Submission not found." }, 404);
  if (!submission.submitter_email) return respond({ error: "This submission has no email address." }, 400);
  if (!["approved", "rejected"].includes(submission.status)) return respond({ error: "The submission has no final review decision yet." }, 409);
  const approved = submission.status === "approved";
  const subject = (approved ? "Your game was approved: " : "An update about your game: ") + submission.title;
  const message = approved ? "Good news! “" + submission.title + "” was approved for PixelVault. Visit the arcade to see it." : "Your game “" + submission.title + "” was not approved for PixelVault this time. You can update your submission and send a revised version for review.";
  const mailResponse = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + mailKey, "Content-Type": "application/json" }, body: JSON.stringify({ from: fromEmail, to: [submission.submitter_email], subject, text: message }) });
  if (!mailResponse.ok) return respond({ error: "The decision was saved, but the email provider could not send the notification." }, 502);
  return respond({ sent: true });
});
