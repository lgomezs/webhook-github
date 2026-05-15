# GitHub ChatOps Deploy Bot - Configuración Completa con Render

# Objetivo

Permitir ejecutar despliegues desde comentarios en Pull Requests usando:

```bash
/deploy-paas --supraenv des --env des
```

El flujo final es:

```text
PR Comment
   ↓
GitHub App Webhook
   ↓
Node.js Bot (Render)
   ↓
workflow_dispatch
   ↓
GitHub Actions
   ↓
Maven + Docker Build + Push
```

---

# Arquitectura Final

```text
GitHub PR Comment
      ↓
GitHub App
      ↓
Render Webhook Bot
      ↓
GitHub REST API
      ↓
workflow_dispatch
      ↓
GitHub Actions Workflow
      ↓
Docker Publish
```

---

# 1. Crear Workflow GitHub Actions

Ruta:

```text
.github/workflows/paas-maven-deploy-snapshots.yml
```

Contenido final:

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

permissions:
  contents: read
  packages: write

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
          echo "SUPRAENVS=${{ inputs.SUPRAENVS }}"
          echo "ENVS=${{ inputs.ENVS }}"
          echo "IMAGE=${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}"
```

---

# 2. Secrets GitHub Actions

Repositorio → Settings → Secrets and variables → Actions

Crear:

| Secret       | Valor                  |
| ------------ | ---------------------- |
| REGISTRY_URL | docker.io              |
| DP_USERNAME  | usuario dockerhub      |
| DP_PASSWORD  | dockerhub access token |

---

# 3. Crear GitHub App

Ruta:

```text
GitHub → Settings → Developer Settings → GitHub Apps
```

---

# 4. Configuración GitHub App

## App Name

```text
AppActionDeploy
```

## Homepage URL

```text
https://github.com/lgomezs
```

## Webhook URL FINAL

```text
https://webhook-github-ey48.onrender.com/webhook
```

---

# 5. Permisos GitHub App

## Repository Permissions

| Permiso  | Valor          |
| -------- | -------------- |
| Actions  | Read and write |
| Contents | Read-only      |
| Metadata | Read-only      |

---

# 6. Eventos Suscritos

Activar:

```text
Issue comment
```

---

# 7. Instalar GitHub App

Seleccionar:

```text
All repositories
```

o:

```text
order-processing-temporalio
```

---

# 8. Obtener Datos Necesarios

## App ID

GitHub App → General

```text
3725701
```

---

## Installation ID

Obtener desde:

```bash
https://api.github.com/app/installations
```

Resultado:

```text
132641794
```

---

# 9. Crear Proyecto Node.js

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

# 10. package.json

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

# 11. parser.js

```js
export function parseDeployCommand(text) {
  const supraenv = text.match(/--supraenv\s+(\w+)/)?.[1];
  const env = text.match(/--env\s+(\w+)/)?.[1];

  return {
    SUPRAENVS: supraenv,
    ENVS: env
  };
}
```

---

# 12. github.js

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
```

---

# 13. server.js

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
  GITHUB_REPO_OWNER,
  GITHUB_REPO_NAME,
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

  const inputs = parseDeployCommand(comment);

  if (!inputs.SUPRAENVS || !inputs.ENVS) {
    return res.status(400).send("Invalid command");
  }

  try {
    const token = await getInstallationToken(
      GITHUB_APP_ID,
      GITHUB_INSTALLATION_ID
    );

    await axios.post(
      `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/actions/workflows/paas-maven-deploy-snapshots.yml/dispatches`,
      {
        ref: "main",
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
```

---

# 14. .gitignore

```gitignore
node_modules
.env
private-key.pem
```

---

# 15. Variables Entorno Render

En Render → Environment Variables

| Variable               | Valor                       |
| ---------------------- | --------------------------- |
| GITHUB_APP_ID          | 3725701                     |
| GITHUB_INSTALLATION_ID | 132641794                   |
| GITHUB_REPO_OWNER      | lgomezs                     |
| GITHUB_REPO_NAME       | order-processing-temporalio |
| PORT                   | 3000                        |
| GITHUB_PRIVATE_KEY     | contenido PEM completo      |

---

# 16. Crear Servicio Render

Plataforma:

https://render.com

---

# 17. Configuración Render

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

# 18. URL Final Render

```text
https://webhook-github-ey48.onrender.com
```

Webhook GitHub App:

```text
https://webhook-github-ey48.onrender.com/webhook
```

---

# 19. Flujo Final

Comentario en PR:

```bash
/deploy-paas --supraenv des --env des
```

Flujo:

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
```

---

# 20. Resultado Final

Ahora cualquier comentario:

```bash
/deploy-paas --supraenv des --env des
```

dispara automáticamente:

* workflow_dispatch
* compilación Maven
* build Docker
* push DockerHub
* despliegue snapshot
