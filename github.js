import fs from "fs";
import jwt from "jsonwebtoken";
import axios from "axios";

//const PRIVATE_KEY = fs.readFileSync("./private-key.pem", "utf8");

const PRIVATE_KEY =
  process.env.GITHUB_PRIVATE_KEY.replace(/\\n/g, '\n');

  
export function createJWT(appId) {
    const now = Math.floor(Date.now() / 1000);

    return jwt.sign(
        {
            iat: now,
            exp: now + 600,
            iss: appId,
        },
        PRIVATE_KEY,
        { algorithm: "RS256" }
    );
}

export async function getInstallationToken(appId, installationId) {
    const jwtToken = createJWT(appId);

    const res = await axios.post(
        `https://api.github.com/app/installations/${installationId}/access_tokens`,
        {},
        {
            headers: {
                Authorization: `Bearer ${jwtToken}`,
                Accept: "application/vnd.github+json",
            },
        }
    );

    return res.data.token;
}