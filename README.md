# GitHub ChatOps Deploy Bot + Plataforma CI/CD Distribuida con Quarkus, Docker, Render y GitHub Actions

# Introducción

En este proyecto desarrollé una plataforma completa de automatización DevOps basada en ChatOps que permite ejecutar despliegues directamente desde comentarios en Pull Requests de GitHub para ambientes previos como DES , PRE.

La solución integra:

- GitHub Apps
- Webhooks
- Node.js
- Render
- GitHub Actions
- DockerHub
- Maven
- Quarkus
- Docker
- Automatización CI/CD
- Despliegues automáticos

El objetivo principal fue construir una arquitectura moderna, desacoplada y reutilizable para múltiples repositorios, donde un simple comentario en una PR pueda ejecutar pipelines completos de despliegue.

---

# Resultado Final

Con un comentario como:

```bash
/deploy-paas --supraenv des --env des
```

![Screenshot from running application](images/comment-paas.png?raw=true "Screenshot JWT Spring Security Demo")

el sistema automáticamente:

✅ Detecta comentarios en Pull Requests  
✅ Valida comandos ChatOps  
✅ Ejecuta workflows dinámicamente  
✅ Obtiene la branch del PR  
✅ Compila aplicaciones Maven/Quarkus  
✅ Construye imágenes Docker  
✅ Publica imágenes en DockerHub  
✅ Despliega automáticamente en Render  
✅ Publica resultados en la Pull Request  
✅ Soporta múltiples repositorios  

---

# Arquitectura General

```text
                    ┌──────────────────────┐
                    │   Pull Request       │
                    │ GitHub Comment       │
                    └──────────┬───────────┘
                               │
                               ▼
                    ┌──────────────────────┐
                    │     GitHub App       │
                    │  Issue Comment Event │
                    └──────────┬───────────┘
                               │ Webhook
                               ▼
               ┌─────────────────────────────┐
               │ ChatOps Deploy Bot          │
               │ Node.js + Express + Render  │
               └──────────┬──────────────────┘
                          │
                          ▼
          ┌────────────────────────────────────┐
          │ GitHub Actions workflow_dispatch   │
          └────────────────┬───────────────────┘
                           │
                           ▼
               ┌────────────────────────┐
               │ Maven + Quarkus Build  │
               └──────────┬─────────────┘
                          │
                          ▼
               ┌────────────────────────┐
               │ Docker Image Build     │
               └──────────┬─────────────┘
                          │
                          ▼
               ┌────────────────────────┐
               │ DockerHub Registry     │
               └──────────┬─────────────┘
                          │
                          ▼
               ┌────────────────────────┐
               │ Render Deployment      │
               │ Deploy Hook Trigger    │
               └──────────┬─────────────┘
                          │
                          ▼
               ┌────────────────────────┐
               │ Quarkus Application    │
               │ Running on Render      │
               └────────────────────────┘
```

---

# Componentes de la Solución

| Componente | Tecnología |
|---|---|
| ChatOps Bot | Node.js + Express |
| Hosting Bot | Render |
| Backend App | Quarkus |
| Build Tool | Maven |
| CI/CD | GitHub Actions |
| Registry | DockerHub |
| Deploy Runtime | Docker |
| Trigger | GitHub App |
| Comunicación | Webhooks |
| Automatización | workflow_dispatch |

---

# Repositorios Utilizados

## Repositorio ChatOps Bot

Contiene:

- Webhook server
- Integración GitHub App
- Parser de comandos
- Trigger workflows
- Gestión tokens GitHub

## Repositorio Aplicación Quarkus

Contiene:

- aplicación Java Quarkus
- workflow CI/CD
- Dockerfile
- integración Render
- despliegue automatizado

---

# ChatOps Bot - Node.js + Express

El chatbot es el núcleo de toda la arquitectura.

Se encarga de:

- escuchar eventos GitHub
- validar comentarios
- parsear comandos
- identificar Pull Requests
- obtener branch dinámica
- disparar workflows GitHub Actions
- soportar múltiples repositorios

Repo: https://github.com/lgomezs/webhook-github


![Screenshot from running application](images/run-actions.png?raw=true "Screenshot JWT Spring Security Demo")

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

# Parser de comandos ChatOps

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

# GitHub Actions CI/CD

El pipeline implementa:

- validación snapshot
- compilación Maven
- build Quarkus
- build Docker
- push DockerHub
- deploy automático Render
- comentarios automáticos PR

---

# Workflow Principal

```yaml
name: paas-maven-deploy-snapshots

on:
  workflow_dispatch:
    inputs:
      SUPRAENVS:
        required: true
        type: string

      ENVS:
        required: true
        type: string

      PR_NUMBER:
        required: true
        type: string

env:
  JAVA_VERSION: '21'
  IMAGE_NAME: lgomezs/order-processing
  REGISTRY: ${{ secrets.REGISTRY_URL }}

jobs:
  deploy-snapshot:
    runs-on: ubuntu-latest

    steps:

      - uses: actions/checkout@v4

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 21

      - name: Build Quarkus
        run: mvn clean package -DskipTests

      - name: Build Docker
        run: |
          docker build \
            -f src/main/docker/Dockerfile.jvm \
            -t ${{ env.IMAGE_NAME }}:${{ github.sha }} .

      - name: Push Docker Image
        run: |
          docker push \
            docker.io/${{ env.IMAGE_NAME }}:${{ github.sha }}

      - name: Trigger Render Deployment
        run: |
          curl --fail --silent --show-error \
            -X POST "${{ secrets.RENDER_DEPLOY_HOOK }}"
```

---

# Aplicación Quarkus

La plataforma despliega automáticamente una aplicación desarrollada con Quarkus.

Características:

- Java 21
- Maven
- Dockerized
- Compatible Render
- Configuración dinámica de puertos

Repo: https://github.com/lgomezs/order-processing-temporalio

---

# application.properties

```properties
quarkus.http.host=0.0.0.0
quarkus.http.port=${PORT:8080}
```

---

# Deploy Automático Render

La solución implementa deploy continuo usando Render Deploy Hooks.

## Flujo

```text
GitHub Actions
   ↓
Docker Push
   ↓
Render Deploy Hook
   ↓
Render descarga imagen
   ↓
Deploy automático
```

---

![Screenshot from running application](images/deploy.png?raw=true "Screenshot JWT Spring Security Demo")

# Variables GitHub Secrets

| Secret | Descripción |
|---|---|
| DP_USERNAME | DockerHub User |
| DP_PASSWORD | DockerHub Token |
| REGISTRY_URL | docker.io |
| RENDER_DEPLOY_HOOK | Render Deploy URL |

---

# Características Técnicas Implementadas

## CI/CD

✅ workflow_dispatch  
✅ Build Maven  
✅ Docker Build  
✅ Docker Push  
✅ Deploy automático  

## ChatOps

✅ comandos PR  
✅ parser dinámico  
✅ multi repositorio  
✅ GitHub App  
✅ Webhooks  

## DevOps

✅ Docker  
✅ Render  
✅ GitHub Actions  
✅ Deploy Hooks  
✅ DockerHub  

## Seguridad

✅ GitHub App JWT  
✅ Installation Tokens  
✅ GitHub Secrets  
✅ Variables protegidas  

---

# Resultado Arquitectónico

Se implementó una plataforma DevOps moderna orientada a automatización y ChatOps basada en:

- GitHub Apps
- GitHub Webhooks
- GitHub Actions
- Node.js
- Express
- Quarkus
- Maven
- Docker
- DockerHub
- Render
- CI/CD distribuido

La solución permite centralizar despliegues multi repositorio mediante comentarios en Pull Requests, automatizando completamente el ciclo de integración y entrega continua.


---

# Configuración Completa de Variables de Entorno

La solución requiere variables tanto para:

1. GitHub Actions
2. Webhook Bot Node.js
3. Render
4. DockerHub
5. Quarkus Application

---

# Variables GitHub Actions

Ruta:

```text
GitHub Repository
→ Settings
→ Secrets and variables
→ Actions
```

## Secrets Configurados

| Secret | Descripción |
|---|---|
| DP_USERNAME | Usuario DockerHub |
| DP_PASSWORD | Token DockerHub |
| REGISTRY_URL | docker.io |
| RENDER_DEPLOY_HOOK | URL deploy hook Render |

---

# DockerHub Access Token

Para evitar usar password real se creó un Access Token.

Ruta:

```text
DockerHub
→ Account Settings
→ Security
→ New Access Token
```

El token fue almacenado como:

```text
DP_PASSWORD
```

---

# Variables Render - Webhook Bot

Servicio:

```text
webhook-github-ey48
```

## Variables configuradas

| Variable | Descripción |
|---|---|
| GITHUB_APP_ID | ID GitHub App |
| GITHUB_INSTALLATION_ID | Installation ID |
| GITHUB_PRIVATE_KEY | PEM completo |
| PORT | Puerto Render |

---

# Configuración GITHUB_PRIVATE_KEY

Uno de los principales problemas encontrados fue cómo almacenar correctamente el PEM dentro de Render.

La clave privada descargada desde GitHub App:

```pem
-----BEGIN RSA PRIVATE KEY-----
...
-----END RSA PRIVATE KEY-----
```

debía almacenarse completa en una sola variable de entorno.

Para resolver problemas de saltos de línea se utilizó:

```js
process.env.GITHUB_PRIVATE_KEY.replace(/\\n/g, '\n');
```

Esto permitió reconstruir correctamente el PEM en runtime.

---

# Variables Aplicación Quarkus

Archivo:

```text
src/main/resources/application.properties
```

Configuración utilizada:

```properties
quarkus.http.host=0.0.0.0
quarkus.http.port=${PORT:8080}
```

---

# Registro GitHub App

Ruta:

```text
GitHub
→ Settings
→ Developer Settings
→ GitHub Apps
```

---

# Configuración Utilizada

## App Name

```text
AppActionDeploy
```

---

## Homepage URL

```text
https://github.com/lgomezs
```

---

## Webhook URL

```text
https://webhook-github-ey48.onrender.com/webhook
```

---

# Repository Permissions

| Permiso | Nivel |
|---|---|
| Actions | Read and write |
| Contents | Read-only |
| Metadata | Read-only |

---

# Eventos Subscritos

```text
Issue comment
```

---

# Instalación GitHub App

La App fue instalada sobre:

- repositorios específicos
- arquitectura multi repositorio

Esto permitió centralizar despliegues desde un único chatbot.

---

# Configuración Render Deploy Hook

Ruta:

```text
Render
→ Service
→ Settings
→ Deploy Hook
```

Render genera una URL como:

```text
https://api.render.com/deploy/srv-xxxx?key=xxxx
```

La URL se almacena como:

```text
RENDER_DEPLOY_HOOK
```

---

# Arquitectura DevOps Final

La plataforma final implementa:

✅ ChatOps  
✅ CI/CD distribuido  
✅ Multi repositorio  
✅ Docker Build automático  
✅ Deploy automático Render  
✅ GitHub Apps  
✅ Webhooks  
✅ DockerHub Registry  
✅ Comentarios automáticos PR  
✅ Branch dinámica  
✅ Seguridad mediante JWT  
✅ Infrastructure Automation  

---

# Conclusión

Este proyecto permitió construir una plataforma moderna de automatización DevOps inspirada en arquitecturas utilizadas en grandes plataformas de ingeniería.

La solución combina:

- ChatOps
- GitHub Apps
- CI/CD
- Docker
- Quarkus
- Render
- GitHub Actions
- Automatización basada en Pull Requests

permitiendo transformar comentarios en Pull Requests en despliegues completamente automatizados y distribuidos.


---

# Flujo Completo de Configuración

La plataforma requiere configurar correctamente:

1. GitHub App
2. Webhook Bot Node.js
3. GitHub Actions
4. DockerHub
5. Render
6. Aplicación Quarkus

---

# Paso 1 - Crear GitHub App

Ruta:

```text
GitHub
→ Settings
→ Developer Settings
→ GitHub Apps
→ New GitHub App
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

# Repository Permissions

| Permiso | Nivel |
|---|---|
| Actions | Read and write |
| Contents | Read-only |
| Metadata | Read-only |

---

# Eventos Subscritos

Activar:

```text
Issue comment
```

---

# Paso 2 - Generar Private Key

Dentro de la GitHub App:

```text
Generate Private Key
```

Esto descarga un archivo:

```text
private-key.pem
```

El contenido completo del PEM se utilizará posteriormente como variable de entorno.

---

# Paso 3 - Instalar GitHub App

Instalar la aplicación sobre:

- todos los repositorios
o
- repositorios específicos

Después de instalar:

```text
GitHub App
→ Install App
```

copiar:

- App ID
- Installation ID

---

# Paso 4 - Configurar Variables en Render (Webhook Bot)

Servicio Render:

```text
webhook-github-ey48
```

Ruta:

```text
Render
→ Service
→ Environment
```

---

# Variables Configuradas en Render

| Variable | Descripción |
|---|---|
| GITHUB_APP_ID | ID GitHub App |
| GITHUB_INSTALLATION_ID | Installation ID |
| GITHUB_PRIVATE_KEY | contenido PEM |
| PORT | puerto runtime |

---

# Configuración GITHUB_PRIVATE_KEY

El contenido completo del archivo:

```text
private-key.pem
```

debe copiarse dentro de:

```text
GITHUB_PRIVATE_KEY
```

El backend Node.js reconstruye correctamente los saltos de línea utilizando:

```js
process.env.GITHUB_PRIVATE_KEY.replace(/\\n/g, '\n');
```

---

# Paso 5 - Configurar GitHub Secrets

Ruta:

```text
GitHub Repository
→ Settings
→ Secrets and variables
→ Actions
```

---

# Secrets Configurados

| Secret | Descripción |
|---|---|
| DP_USERNAME | usuario DockerHub |
| DP_PASSWORD | access token DockerHub |
| REGISTRY_URL | docker.io |
| RENDER_DEPLOY_HOOK | deploy hook Render |

---

# Paso 6 - Crear DockerHub Access Token

Ruta:

```text
DockerHub
→ Account Settings
→ Security
→ New Access Token
```

El token generado se almacena como:

```text
DP_PASSWORD
```

---

# Paso 7 - Configurar Render Deploy Hook

Ruta:

```text
Render
→ Service
→ Settings
→ Deploy Hook
```

Render genera una URL similar a:

```text
https://api.render.com/deploy/srv-xxxx?key=xxxx
```

La URL completa debe almacenarse en GitHub Secrets como:

```text
RENDER_DEPLOY_HOOK
```

---

# Paso 8 - Configurar Quarkus para Render

Archivo:

```text
src/main/resources/application.properties
```

Configuración:

```properties
quarkus.http.host=0.0.0.0
quarkus.http.port=${PORT:8080}
```

Esto permite que Render asigne dinámicamente el puerto de ejecución.

---

# Paso 10 - Configurar Servicio Render para Quarkus

En Render:

```text
New +
→ Web Service
→ Existing Image
```

---

# Image URL

```text
docker.io/lgomezs/order-processing:latest
```

---

# Auto Deploy

Activar:

```text
Auto Deploy
```

---

# Resultado Final

Una vez configurado todo el flujo:

```text
PR Comment
→ GitHub App
→ Webhook Bot
→ workflow_dispatch
→ GitHub Actions
→ Maven Build
→ Docker Build
→ Docker Push
→ Render Deploy Hook
→ Deploy Quarkus
```

