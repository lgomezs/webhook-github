# GitHub ChatOps Deploy Bot - Arquitectura Completa

# Objetivo

Permitir ejecutar despliegues desde comentarios en Pull Requests usando:

```bash
/deploy-paas --supraenv des --env des
```

Y lograr automáticamente:

* detectar comentario PR
* disparar GitHub Actions
* compilar Maven
* construir Docker
* publicar imagen
* comentar resultado en la PR
* soportar múltiples repositorios

---

# Arquitectura Final

```text
PR Comment
   ↓
GitHub App Webhook
   ↓
Render Node.js Bot
   ↓
workflow_dispatch
   ↓
GitHub Actions
   ↓
Maven Build
   ↓
Docker Build
   ↓
Docker Push
   ↓
PR Comment Status
```

---

# Tecnologías Utilizadas

| Herramienta       | Uso               |
| ----------------- | ----------------- |
| GitHub App        | recibir webhooks  |
| Node.js + Express | bot webhook       |
| Render            | hosting bot       |
| GitHub Actions    | CI/CD             |
| DockerHub         | registry imágenes |
| Maven             | build Java        |
| Quarkus           | aplicación        |
| workflow_dispatch | trigger workflows |

---

# 1. Crear Workflow GitHub Actions

Ruta:

```text
.github/workflows/paas-maven-deploy-snapshots.yml
```

---

# Workflow Final

```yaml
name: paas-maven-deploy-snapshots

on:
  workflow_dispatch:
    inputs:
      SUPRAENVS:
        description: "Supraentornos destino (des/pre)"
        required: true
        type: string

      ENVS:
        description: "Entornos destino"
        required: true
        type: string

      PR_NUMBER:
        description: "Pull Request Number"
        required: true
        type: string

permissions:
  contents: read
  packages: write
  pull-requests: write
  issues: write

env:
  JAVA_VERSION: '21'
  IMAGE_NAME: lgomezs/order-processing
  REGISTRY: ${{ secrets.REGISTRY_URL }}

jobs:
  deploy-snapshot:
    name: Build & Publish Snapshot Image
    runs-on: ubuntu-latest

    if: contains(inputs.SUPRAENVS, 'des') || contains(inputs.SUPRAENVS, 'pre')

    steps:

      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Print workflow inputs
        run: |
          echo "SUPRAENVS=${{ inputs.SUPRAENVS }}"
          echo "ENVS=${{ inputs.ENVS }}"
          echo "PR_NUMBER=${{ inputs.PR_NUMBER }}"

      - name: Setup JDK 21
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: ${{ env.JAVA_VERSION }}
          cache: maven

      - name: Verify Maven installation
        run: mvn -version

      - name: Validate snapshot version
        run: |
          VERSION=$(mvn help:evaluate \
            -Dexpression=project.version \
            -q \
            -DforceStdout)

          echo "Detected version: $VERSION"

          if [[ "$VERSION" != *"-SNAPSHOT" ]]; then
            echo "ERROR: Este workflow solo soporta versiones SNAPSHOT"
            exit 1
          fi

      - name: Build Quarkus application
        run: mvn clean package -DskipTests

      - name: Validate Dockerfile.jvm exists
        run: |
          if [ ! -f src/main/docker/Dockerfile.jvm ]; then
            echo "ERROR: No existe src/main/docker/Dockerfile.jvm"
            exit 1
          fi

          echo "Dockerfile.jvm encontrado correctamente"

      - name: Build Docker image
        run: |
          docker build \
            -f src/main/docker/Dockerfile.jvm \
            -t ${{ env.IMAGE_NAME }}:${{ github.sha }} .

      - name: Login to DockerHub
        env:
          DP_USERNAME: ${{ secrets.DP_USERNAME }}
          DP_PASSWORD: ${{ secrets.DP_PASSWORD }}
        run: |
          echo "${DP_PASSWORD}" | docker login \
            -u "${DP_USERNAME}" \
            --password-stdin

      - name: Tag Docker image
        run: |
          docker tag \
            ${{ env.IMAGE_NAME }}:${{ github.sha }} \
            ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}

      - name: Publish Docker image
        run: |
          docker push \
            ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}

      - name: Deployment summary
        run: |
          echo "Deploy snapshot completado"

      - name: Comment PR Success
        if: success()
        uses: actions/github-script@v7
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          script: |
            github.rest.issues.createComment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: Number('${{ inputs.PR_NUMBER }}'),
              body: `
              ✅ Deploy completado correctamente

              Environment:
              - SUPRAENVS: ${{ inputs.SUPRAENVS }}
              - ENVS: ${{ inputs.ENVS }}

              Docker Image:
              \`${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}\`
              `
            })

      - name: Comment PR Failure
        if: failure()
        uses: actions/github-script@v7
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          script: |
            github.rest.issues.createComment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: Number('${{ inputs.PR_NUMBER }}'),
              body: `
              ❌ Deploy falló

              Revisar workflow:
              https://github.com/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}
              `
            })
```

---

# 2. GitHub Secrets

Repositorio → Settings → Secrets and variables → Actions

| Secret       | Valor                  |
| ------------ | ---------------------- |
| REGISTRY_URL | docker.io              |
| DP_USERNAME  | usuario dockerhub      |
| DP_PASSWORD  | dockerhub access token |

---

# 3. Crear GitHub App

Ruta:

```text
GitHub → Settings → Developer settings → GitHub Apps
```

---

# Configuración GitHub App

## App Name

```text
AppActionDeploy
```

## Homepage URL

```text
https://github.com/lgomezs
```

## Webhook URL

```text
https://webhook-github-ey48.onrender.com/webhook
```

---

# Permisos GitHub App

## Repository Permissions

| Permiso  | Valor          |
| -------- | -------------- |
| Actions  | Read and write |
| Contents | Read-only      |
| Metadata | Read-only      |

---

# Eventos Suscritos

Activar:

```text
Issue comment
```

---

# Instalar GitHub App

Seleccionar:

* All repositories
  o
* repositorios específicos

---

# 4. Proyecto Node.js

Estructura:

```text
webhook/
├── server.js
├── github.js
├── parser.js
├── package.json
├── .gitignore
└── .env
```

---

# package.json

```json
{
  "name": "paas-github-bot",
  "version": "1.0.0",
  "type": "module",
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "axios": "^1.6.0",
    "dotenv": "^17.2.3",
    "express": "^4.18.2",
    "jsonwebtoken": "^9.0.0"
  }
}
```

---

# parser.js

```js
export function parseDeployCommand(text) {

  const supraenv =
    text.match(/--supraenv\s+(\w+)/)?.[1];

  const env =
    text.match(/--env\s+(\w+)/)?.[1];

  return {
    SUPRAENVS: supraenv,
    ENVS: env
  };
}
```

---

# github.js

```js
import jwt from "jsonwebtoken";
import axios from "axios";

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

export async function getInstallationToken(
  appId,
  installationId
) {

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
```

---

# server.js

```js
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

  if (!comment.startsWith("/deploy-paas")) {
    return res.sendStatus(200);
  }

  const issue = req.body.issue;

  if (!issue.pull_request) {
    console.log("Comment is not from a PR");
    return res.sendStatus(200);
  }

  const repoOwner = req.body.repository.owner.login;
  const repoName = req.body.repository.name;

  const prNumber = issue.number;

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

    const prResponse = await axios.get(
      `https://api.github.com/repos/${repoOwner}/${repoName}/pulls/${prNumber}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json"
        }
      }
    );

    const ref = prResponse.data.head.ref;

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
      `Workflow triggered for ${repoOwner}/${repoName}`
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
```

---

# .gitignore

```gitignore
node_modules
.env
private-key.pem
```

---

# 5. Despliegue Render

Plataforma:

https://render.com

---

# Crear Web Service

## Runtime

```text
Node
```

## Build Command

```bash
npm install
```

## Start Command

```bash
npm start
```

---

# Variables Entorno Render

| Variable               | Valor                  |
| ---------------------- | ---------------------- |
| GITHUB_APP_ID          | App ID                 |
| GITHUB_INSTALLATION_ID | Installation ID        |
| PORT                   | 3000                   |
| GITHUB_PRIVATE_KEY     | contenido PEM completo |

---

# URL Final

```text
https://webhook-github-ey48.onrender.com
```

Webhook:

```text
https://webhook-github-ey48.onrender.com/webhook
```

---

# Resultado Final

Ahora cualquier comentario:

```bash
/deploy-paas --supraenv des --env des
```

produce automáticamente:

* detección webhook
* workflow_dispatch
* compilación Maven
* build Docker
* push DockerHub
* comentario éxito/error PR
* soporte multi repositorio
* branch dinámica del PR
* despliegue centralizado desde Render

---

# Resultado Arquitectónico

Se implementó una plataforma ChatOps distribuida basada en:

* GitHub Apps
* Webhooks
* GitHub Actions
* Node.js
* Render
* DockerHub
* Maven
* Pull Request Automation

Con soporte multi-repo y feedback automático en PRs.
