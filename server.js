import express from "express";
import axios from "axios";
import dotenv from "dotenv";
import { getInstallationToken } from "./github.js";
import { parseDeployCommand } from "./parser.js";

dotenv.config();

const app = express();
app.use(express.json());

const {
    GITHUB_APP_ID,
    GITHUB_INSTALLATION_ID,
    GITHUB_REPO_OWNER,
    GITHUB_REPO_NAME,
    PORT
} = process.env;

app.post("/webhook", async (req, res) => {
    const comment = req.body.comment?.body || "";

    if (!comment.startsWith("/deploy-paas")) {
        return res.sendStatus(200);
    }

    const inputs = parseDeployCommand(comment);

    if (!inputs.SUPRAENVS || !inputs.ENVS) {
        return res.status(400).send("Invalid command");
    }

    try {
        const token = await getInstallationToken(
            GITHUB_APP_ID,
            GITHUB_INSTALLATION_ID
        );


        const workflows = await axios.get(
            `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/actions/workflows`,
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: "application/vnd.github+json"
                }
            }
        );

        console.log(JSON.stringify(workflows.data, null, 2));

        await axios.post(
            `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/actions/workflows/paas-maven-deploy-snapshots.yml/dispatches`,
            {
                ref: "develop",
                inputs
            },
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: "application/vnd.github+json"
                }
            }
        );

        console.log("Workflow triggered");

    } catch (err) {
        console.error(err.response?.data || err.message);
    }

    res.sendStatus(200);
});

app.listen(PORT || 3000, () => {
    console.log(`Bot running on port ${PORT}`);
});