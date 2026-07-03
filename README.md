# Codebase Chat

Codebase Chat is a RAG-powered application that allows developers to chat with their codebases using natural language.

Upload a repository archive, and the system will:

* Extract source files
* Chunk code into semantic sections
* Generate vector embeddings
* Index chunks for retrieval
* Answer questions using a Groq-powered LLM

Instead of manually searching through hundreds of files, developers can ask questions such as:

* How does authentication work?
* Where is the user model defined?
* Explain the API architecture.
* How are products fetched?
* Which file handles payment processing?

---

## Features

* Repository ZIP upload
* Automatic repository extraction
* Semantic code chunking
* Vector embeddings generation
* Similarity-based retrieval
* Retrieval-Augmented Generation (RAG)
* Groq-powered responses
* Context-aware code explanations
* Modern Next.js UI

---

## How It Works

```text
Repository Upload
        ↓
ZIP Extraction
        ↓
File Processing
        ↓
Code Chunking
        ↓
Embedding Generation
        ↓
Vector Storage
        ↓
User Question
        ↓
Similarity Search
        ↓
Relevant Chunks
        ↓
Groq LLM
        ↓
Answer
```

---

## Tech Stack

### Frontend

* Next.js
* TypeScript
* Tailwind CSS

### AI & RAG

* Groq
* Embeddings Model
* Vector Search

### Storage

* Vector Embeddings Storage

---

## Project Structure

```text
app/
├── api/
│   ├── retrieve-file-name/
│   ├── upload/
│   └── chat/
│
components/
├── chatArena/
├── MarkDown/
│
lib/
├── chunker/
├── embeddings/
├── extracts/
├── vector-store/
│
uploads/
```

---

## RAG Pipeline

### 1. Repository Ingestion

The uploaded repository archive is extracted and scanned.

Ignored directories:

```text
node_modules
.next
dist
build
.git
coverage
```

Supported files:

```text
js
jsx
ts
tsx
json
md
```

### 2. Chunking

Code is divided into meaningful chunks.

Examples:

* Functions
* Classes
* Components
* API Routes

### 3. Embeddings

Each chunk is transformed into a vector representation that captures semantic meaning.

### 4. Retrieval

When a user asks a question:

1. The query is embedded.
2. Similar chunks are retrieved.
3. Relevant context is selected.
4. Context is sent to the LLM.

### 5. Generation

Groq generates a response grounded in the retrieved code context.

---

## Installation

```bash
git clone <repository-url>

cd codebase-chat

npm install

npm run dev
```

---

## Environment Variables

```env
GROQ_API_KEY=your_api_key

```

---

## Example Questions

* Explain the authentication flow.
* Where is JWT generated?
* Which route handles login?
* How is database access implemented?
* Show the relationship between services and controllers.
* Explain the project architecture.

---

## Future Improvements

* AST-based chunking
* Hybrid search (Keyword + Vector)
* Repository architecture diagrams
* Multi-repository support
* Conversation memory
* Streaming responses
* Local LLM support
* Repository summaries
* Code dependency visualization

---

## License

MIT License

Feel free to fork, modify, and improve the project.
