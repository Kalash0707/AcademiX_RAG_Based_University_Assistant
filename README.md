
# AcademicX – RAG-Based University Academic Assistant

## Project Overview

AcademicX is a RAG-Based University Academic Assistant designed to help students and users find information from academic documents easily.

The system uses Retrieval-Augmented Generation (RAG) technology to retrieve relevant information from uploaded documents and generate meaningful answers using a Large Language Model (LLM).

The main goal of this project is to make academic information searching easier, faster, and more convenient.

## Key Features

- Upload and process academic PDF documents.
- Extract useful information from documents.
- Retrieval-Augmented Generation (RAG) based question answering.
- Semantic search for finding relevant information.
- Generate answers based on document content.
- Local vector database for storing document embeddings.
- React-based user interface.
- Python FastAPI backend.

## Technologies Used

### Frontend
- React
- TypeScript
- Vite
- HTML
- CSS

### Backend
- Python
- FastAPI

### AI and Machine Learning
- Retrieval-Augmented Generation (RAG)
- Large Language Models (LLMs)
- Text Embeddings
- Semantic Search

### Database and Storage
- SQLite
- ChromaDB

## Project Structure

```text
AcademicX/
│
├── backend/
│   ├── app/
│   ├── tests/
│   ├── requirements.txt
│   ├── run.py
│   └── system.py
│
├── frontend/
│   ├── public/
│   ├── src/
│   ├── tests/
│   ├── package.json
│   └── vite.config.ts
│
├── scripts/
│
├── .gitignore
├── README.md
└── start.bat
```

## Installation and Setup

### Prerequisites

Make sure the following are installed:

- Python 3.12
- Node.js
- npm
- Git

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

Move into the project directory:

```bash
cd AcademicX
```

### 2. Backend Setup

Open the terminal:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate the environment on Windows:

```bash
venv\Scripts\activate
```

Install the required dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables in the backend `.env` file.

Start the backend using the project's configured startup command.

For example:

```bash
python run.py
```

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
```

Install the required packages:

```bash
npm install
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed in the terminal.

## How It Works

1. The user uploads an academic PDF document.
2. The system extracts text from the document.
3. The extracted text is divided into smaller chunks.
4. Text embeddings are generated.
5. The embeddings are stored in the vector database.
6. The user asks a question.
7. The system retrieves relevant information using semantic search.
8. The retrieved information is passed to the language model.
9. The system generates an answer based on the retrieved context.

## Project Objective

The objective of AcademicX is to provide an intelligent academic assistant that helps students access information from academic documents through document-based question answering and semantic search.

## Important Notes

- Environment files containing API keys and secrets are not included.
- Virtual environments and node_modules are excluded.
- Local databases and vector storage are not included.
- Private university documents and copyrighted PDFs are not included in this public repository.
- Users must configure their own environment variables before running the application.

## Future Scope

- Support for more document formats.
- Improved answer accuracy.
- Multilingual academic assistance.
- Better document retrieval.
- Integration with additional language models.
- Improved user experience.

## License

No license has been specified for this project yet.
