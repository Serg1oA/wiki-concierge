# Wiki Concierge - Lightweight AI-Powered Company Wiki Chatbot

A Flask-based web application that uses AI to help employees find information from company documentation. **Optimized for Render's free tier (256MB RAM)** with lightweight text matching instead of heavy ML models.

## 🚀 Key Features

- **AI-Powered Search**: Uses Google Gemini 2.0 Flash for intelligent responses
- **Document Upload**: Upload company documents and policies
- **RAG (Retrieval-Augmented Generation)**: Finds relevant document passages before answering
- **Lightweight Architecture**: Designed for resource-constrained environments
- **Simple Deployment**: Single Flask app with static file serving

## 🎯 Free Tier Optimizations

This version is specifically optimized for Render's free tier with limited resources:

### ✅ Memory Efficiency
- **Removed Heavy Dependencies**: No `sentence-transformers`, `scikit-learn`, `numpy`, or `torch`
- **TF-IDF Text Matching**: Uses lightweight TF-IDF instead of neural embeddings
- **Reduced Chunk Size**: 300 words vs 500 for better memory usage
- **Chunk Limiting**: Maximum 100 chunks per request to prevent memory overflow

### ✅ Performance Optimizations
- **Standard Library Only**: Text processing uses only Python built-ins
- **Fallback Mechanisms**: Graceful degradation to keyword matching
- **Reduced Top-K**: 3 most relevant chunks instead of 5
- **Memory Monitoring**: Automatic chunk limiting for large documents

## 📦 Dependencies

Minimal dependencies for free tier deployment:

```
Flask
google-generativeai
Werkzeug
gunicorn
```

**Total package size**: ~10MB vs ~150MB with ML libraries

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   Flask App     │    │   Gemini API    │
│   (Static)      │◄──►│   (Backend)     │◄──►│   (External)    │
│                 │    │                 │    │                 │
│ - index.html    │    │ - Text Matching │    │ - AI Responses  │
│ - style.css     │    │ - TF-IDF        │    │ - RAG Prompts   │
│ - script.js     │    │ - Chunking      │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Python 3.8+
- Google Gemini API key
- Git repository

### Local Development

1. **Clone and setup**:
```bash
git clone <your-repo>
cd wiki-concierge
pip install -r requirements.txt
```

2. **Set environment variable**:
```bash
export GEMINI_API_KEY=your_api_key_here
```

3. **Run locally**:
```bash
python app.py
```

4. **Access at**: http://localhost:5000

### Render Deployment

1. **Push to Git** with the optimized code
2. **Create Render Web Service**:
   - Environment: Python 3
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `gunicorn app:app`
   - Plan: Free

3. **Set Environment Variables**:
   - `GEMINI_API_KEY`: Your Google Gemini API key

4. **Deploy** and access your live app!

## 📊 Performance Metrics

### Free Tier Expectations
- **Startup Time**: 30-60 seconds (cold start)
- **Response Time**: 2-5 seconds per query
- **Memory Usage**: 150-200MB under normal load
- **Concurrent Users**: 1-2 recommended

### Resource Usage Comparison

| Component | Original | Lightweight | Savings |
|-----------|----------|-------------|---------|
| Dependencies | ~150MB | ~10MB | **93%** |
| Text Matching | Neural | TF-IDF | **85%** |
| Memory Peak | ~300MB | ~200MB | **33%** |

## 🔧 How It Works

### 1. Document Processing
- Upload company documents
- Parse into manageable chunks (300 words each)
- Extract document metadata and sources

### 2. Text Matching (Lightweight)
- Build TF-IDF index for all chunks
- Calculate cosine similarity between query and chunks
- Select top 3 most relevant passages

### 3. AI Response Generation
- Create RAG prompt with relevant chunks
- Send to Gemini 2.0 Flash API
- Return structured response with sources

### 4. Fallback Mechanisms
- If TF-IDF fails → Keyword matching
- If chunks too large → Automatic limiting
- If API errors → Graceful error messages

## 🛠️ API Endpoints

### Health Check
```bash
GET /health
```
Returns service status and optimization info.

### Chat
```bash
POST /chat
Content-Type: application/json

{
  "question": "What is the vacation policy?",
  "context": "=== Vacation Policy ===\nEmployees get 20 days..."
}
```

## 📈 Monitoring

### Health Endpoint Response
```json
{
  "status": "healthy",
  "service": "Wiki Concierge Backend (Lightweight)",
  "gemini_configured": true,
  "text_matcher": "TF-IDF",
  "optimized_for": "Render Free Tier (256MB RAM)"
}
```

### Key Metrics to Monitor
- Memory usage in Render dashboard
- Response times for chat requests
- Error rates and fallback usage
- API quota usage for Gemini

## 🔍 Troubleshooting

### Common Issues

**Memory Errors**:
- Reduce `chunk_size` in `chunk_text()` function
- Lower `top_k` parameter in `retrieve_relevant_chunks()`
- Add more aggressive chunk limiting

**Timeout Errors**:
- Reduce text processing complexity
- Add request timeouts in frontend
- Consider paid tier for better performance

**API Key Issues**:
- Verify `GEMINI_API_KEY` is set correctly
- Check for extra spaces/characters
- Ensure API key has proper permissions

## 🎯 Use Cases

Perfect for:
- **Small Companies**: Limited IT resources
- **Portfolio Projects**: Showcase AI skills
- **Prototypes**: Quick deployment and testing
- **Internal Tools**: Company documentation search

## 🔮 Future Enhancements

When upgrading to paid tiers:
- **Better Models**: Re-add sentence-transformers for semantic search
- **Caching**: Redis for faster responses
- **Database**: Store document embeddings
- **User Management**: Authentication and user-specific data

## 📄 License

MIT License - Feel free to use for your projects!

## 🤝 Contributing

This is optimized for portfolio projects and free tier deployment. Contributions welcome for:
- Additional optimization techniques
- Better fallback mechanisms
- Enhanced error handling
- Performance monitoring tools

---

**Built for Render Free Tier** 🚀 | **Lightweight & Efficient** ⚡ | **AI-Powered Search** 🤖