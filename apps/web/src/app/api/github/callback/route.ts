// GitHub sends people here instead of the Setup URL when the app has "Request user
// authorization (OAuth) during installation" ticked. The OAuth code is not needed:
// ownership is checked against the user's linked identity, so both paths share one handler.
export { GET } from "@/app/github/setup/route";
