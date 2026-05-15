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
  PORT
} = process.env;

app.get("/", (req, res) => {
  res.send("GitHub ChatOps Bot running");
});

app.post("/webhook", async (req, res) => {

  console.log(JSON.stringify(req.body, null, 2));

  const comment = req.body.comment?.body || "";

  // Ignorar comentarios que no sean deploy
  if (!comment.startsWith("/deploy-paas")) {
    return res.sendStatus(200);
  }

  // Repo dinámico
  const repoOwner = req.body.repository.owner.login;
  const repoName = req.body.repository.name;

  // Branch del PR
  const ref = req.body.pull_request.head.ref;

  // Número PR
  const prNumber = req.body.issue.number;

  // Parse command
  const parsedInputs = parseDeployCommand(comment);

  const inputs = {
    ...parsedInputs,
    PR_NUMBER: prNumber.toString()
  };

  if (!inputs.SUPRAENVS || !inputs.ENVS) {
    return res.status(400).send("Invalid command");
  }

  try {

    const token = await getInstallationToken(
      GITHUB_APP_ID,
      GITHUB_INSTALLATION_ID
    );

    await axios.post(
      `https://api.github.com/repos/${repoOwner}/${repoName}/actions/workflows/paas-maven-deploy-snapshots.yml/dispatches`,
      {
        ref,
        inputs
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json"
        }
      }
    );

    console.log(
      `Workflow triggered for ${repoOwner}/${repoName} on branch ${ref}`
    );

  } catch (err) {

    console.error(
      JSON.stringify(err.response?.data || err.message, null, 2)
    );
  }

  res.sendStatus(200);
});

app.listen(PORT || 3000, () => {
  console.log(`Bot running on port ${PORT}`);
});