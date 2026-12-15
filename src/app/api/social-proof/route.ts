export function GET() {
  // Live customer purchase activity is not public marketing data.
  return Response.json({ items: [] });
}
