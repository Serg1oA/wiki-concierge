# Wiki Concierge
### Live demo: https://wiki-concierge.onrender.com

## 📖 What is this project about?
An AI-powered chatbot that answers questions about company documentation. Users upload policy documents (TXT, MD, PDF, DOCX) and the bot uses RAG (Retrieval-Augmented Generation) with TF-IDF to find relevant context and generate answers using Google's Gemini 2.0 Flash model.

## 💻 Technologies Utilized
- **Backend**: Flask, Python
- **AI/ML**: Google Gemini 2.0 Flash API, custom TF-IDF implementation
- **Document Processing**: PDF.js (client-side), mammoth.js (DOCX), FileReader API
- **Storage**: IndexedDB for client-side document persistence
- **Frontend**: Vanilla JavaScript, CSS
- **RAG Pipeline**: Text chunking, TF-IDF similarity search, context retrieval

## ✨ Current Features / Functionality
- Multi-format document upload (TXT, MD, PDF, DOCX) up to 10MB total
- Client-side document parsing and storage in IndexedDB
- RAG-based question answering:
  - Text chunking with overlap for better context
  - TF-IDF-based similarity search
  - Context-aware prompt generation
  - Source attribution for answers
- Chat interface with typing indicators
- File management (add/remove documents)
- Document preview and metadata display
- Error handling and validation
- CORS support for API integration

## 🛠️ Upcoming Features / Improvements
- Support for more file formats (Excel, PowerPoint)
- Conversation history and context retention
- Improved admin panel for document management
- Self-hosted AI model

