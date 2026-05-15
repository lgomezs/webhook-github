# GitHub ChatOps Deploy Bot - Setup Completo

## Objetivo

Implementar un sistema ChatOps donde un comentario en un Pull Request:

```bash
/deploy-paas --supraenv des --env des
```

dispare automáticamente un GitHub Actions workflow:

```yaml
paas-maven-deploy-snapshots.yml
```

para:

* compilar Maven
* generar imagen Docker
* publicar en Distribution Platform

---

# Arquitectura Final

```text
GitHub PR Comment
        ↓
GitHub App Webhook
        ↓
Node.js Bot (Express)
        ↓
GitHub REST API
        ↓
workflow_dispatch
        ↓
GitHub Actions Workflow
        ↓
Maven + Docker + Publish
```

---

# 1. Crear el Workflow GitHub Actions

Ruta:

```text
.github/workflows/paas-maven-deploy-snapshots.yml
```

Contenido:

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
  IMAGE_NAME: order-processing
  REGISTRY: ${{ secrets.REGISTRY_URL }}

jobs:
  deploy-snapshot:
    name: Build & Publish Snapshot Image
    runs-on: ubuntu-latest

    if: contains(inputs.SUPRAENVS, 'des') || contains(inputs.SUPRAENVS, 'pre')

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup JDK 21
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: ${{ env.JAVA_VERSION }}
          cache: maven

      - name: Validate snapshot version
        run: |
          VERSION=$(./mvnw help:evaluate -Dexpression=project.version -q -DforceStdout)

          echo "Detected version: $VERSION"

          if [[ "$VERSION" != *"-SNAPSHOT" ]]; then
            echo "ERROR: Este workflow solo soporta versiones SNAPSHOT"
            exit 1
          fi

      - name: Build Quarkus application
        run: |
          chmod +x mvnw
          ./mvnw clean package -DskipTests

      - name: Validate Dockerfile.jvm exists
        run: |
          if [ ! -f src/main/docker/Dockerfile.jvm ]; then
            echo "ERROR: No existe src/main/docker/Dockerfile.jvm"
            exit 1
          fi

      - name: Build Docker image using Dockerfile.jvm
        run: |
          docker build \
            -f src/main/docker/Dockerfile.jvm \
            -t ${{ env.IMAGE_NAME }}:${{ github.sha }} .

      - name: Login to Distribution Platform
        env:
          DP_USERNAME: ${{ secrets.DP_USERNAME }}
          DP_PASSWORD: ${{ secrets.DP_PASSWORD }}
        run: |
          echo "${DP_PASSWORD}" | docker login ${{ env.REGISTRY }} \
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

# 2. Crear la GitHub App

Ruta:

```text
GitHub → Settings → Developer Settings → GitHub Apps
```

## Configuración

### App Name

```text
AppActionDeploy
```

### Homepage URL

```text
https://github.com/lgomezs
```

### Webhook URL

Temporalmente usando localtunnel:

```text
https://brown-hotels-cheat.loca.lt/webhook
```

---

# 3. Configurar Permisos GitHub App

## Repository Permissions

| Permiso  | Valor          |
| -------- | -------------- |
| Actions  | Read and write |
| Contents | Read-only      |
| Metadata | Read-only      |

---

# 4. Suscribirse a Eventos

## Subscribe to events

Activar:

```text
Issue comment
```

Esto permite reaccionar a comentarios en Pull Requests.

---

# 5. Instalar la App en el Repo

Ir a:

```text
Install App
```

Seleccionar:

```text
All repositories
```

o específicamente:

```text
order-processing-temporalio
```

---

# 6. Descargar Private Key

En GitHub App:

```text
Generate private key
```

Guardar como:

```text
private-key.pem
```

NO subir a Git.

---

# 7. Crear el Bot Node.js

## Estructura

```text
webhook/
├── server.js
├── github.js
├── parser.js
├── package.json
├── .env
└── private-key.pem
```

---

# 8. package.json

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

# 9. Instalar Dependencias

```bash
npm install
```

---

# 10. Variables .env

```env
GITHUB_APP_ID=3725701
GITHUB_INSTALLATION_ID=132641794
GITHUB_REPO_OWNER=lgomezs
GITHUB_REPO_NAME=order-processing-temporalio
PORT=3000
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
import fs from "fs";
import jwt from "jsonwebtoken";
import axios from "axios";

const PRIVATE_KEY = fs.readFileSync("./private-key.pem", "utf8");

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
```

---

# 14. Ejecutar Localmente

## Iniciar bot

```bash
npm start
```

Resultado esperado:

```text
Bot running on port 3000
```

---

# 15. Exponer Localhost a Internet

Usando localtunnel:

```bash
npx localtunnel --port 3000
```

Resultado:

```text
your url is: https://brown-hotels-cheat.loca.lt
```

---

# 16. Actualizar Webhook URL

En GitHub App:

```text
Webhook URL:
https://brown-hotels-cheat.loca.lt/webhook
```

---

# 17. Probar Manualmente con curl

```bash
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "comment": {
      "body": "/deploy-paas --supraenv des --env des"
    }
  }'
```

Resultado:

* workflow_dispatch ejecutado
* GitHub Action disparado

---

# 18. Probar Desde Pull Request

Comentario en PR:

```bash
/deploy-paas --supraenv des --env des
```

Resultado:

* GitHub App recibe webhook
* Express procesa comentario
* workflow_dispatch se ejecuta
* GitHub Actions despliega

---

# Problemas Encontrados y Soluciones

## Error JWT

```text
A JSON web token could not be decoded
```

### Solución

Usar App ID numérico:

```env
GITHUB_APP_ID=3725701
```

NO usar Client ID:

```text
Iv1.xxxxx
```

---

## Error 404 Workflow

```text
Not Found
```

### Soluciones

* corregir owner repo
* asegurar workflow existente
* usar branch correcta
* instalar correctamente GitHub App

---

## workflows vacíos

```json
{
  "total_count": 0,
  "workflows": []
}
```

### Solución

* habilitar permisos Actions
* instalar correctamente la App
* verificar workflow válido
* verificar Actions habilitado en repo

---

# Resultado Final

Comando en PR:

```bash
/deploy-paas --supraenv des --env des
```

dispara automáticamente:

```text
GitHub Comment
    ↓
Webhook GitHub App
    ↓
Node.js Bot
    ↓
workflow_dispatch
    ↓
GitHub Actions
    ↓
Maven + Docker + Publish
```

