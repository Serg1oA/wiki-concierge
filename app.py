"""
WikiBot Flask App - AI-Powered Company Wiki Chatbot
Fixed version with better error handling and CORS support
"""

import os
import logging
import re
import math
from collections import Counter, defaultdict
from flask import Flask, request, jsonify, render_template, send_from_directory
import google.generativeai as genai
from typing import Dict, Any, List, Tuple
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Configure logging with more detail
logging.basicConfig(
    level=logging.DEBUG,  # Changed to DEBUG for better error tracking
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Initialize Flask app with static folder configuration
app = Flask(__name__, 
            static_folder='static',
            template_folder='templates')

# Add CORS support for development
from flask_cors import CORS
CORS(app)

# Configure Gemini API
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
if not GEMINI_API_KEY:
    logger.error("GEMINI_API_KEY environment variable is not set!")
    # Don't raise error immediately, allow health check to work
    model = None
else:
    try:
        genai.configure(api_key=GEMINI_API_KEY)
        model = genai.GenerativeModel('gemini-2.0-flash-exp')
        logger.info("Gemini 2.0 Flash model initialized successfully")
    except Exception as e:
        logger.error(f"Failed to initialize Gemini model: {e}")
        model = None

class LightweightTextMatcher:
    """
    Lightweight text matching using TF-IDF and simple similarity metrics.
    """
    
    def __init__(self):
        self.word_freq = defaultdict(int)
        self.total_docs = 0
        self.doc_vectors = {}
        
    def preprocess_text(self, text: str) -> List[str]:
        """Simple text preprocessing - lowercase and basic tokenization."""
        text = re.sub(r'[^\w\s]', ' ', text.lower())
        words = [word for word in text.split() if len(word) > 2]
        return words
    
    def build_index(self, chunks: List[Dict[str, str]]):
        """Build a simple TF-IDF index for the chunks."""
        self.total_docs = len(chunks)
        self.word_freq.clear()
        self.doc_vectors.clear()
        
        for chunk in chunks:
            words = self.preprocess_text(chunk['combined'])
            unique_words = set(words)
            for word in unique_words:
                self.word_freq[word] += 1
        
        for i, chunk in enumerate(chunks):
            words = self.preprocess_text(chunk['combined'])
            word_count = Counter(words)
            
            doc_vector = {}
            for word, count in word_count.items():
                if self.word_freq[word] > 0:
                    tf = count / len(words)
                    idf = math.log(self.total_docs / self.word_freq[word])
                    doc_vector[word] = tf * idf
            
            self.doc_vectors[i] = doc_vector
    
    def calculate_similarity(self, query_words: List[str], doc_vector: Dict[str, float]) -> float:
        """Calculate cosine similarity between query and document."""
        if not doc_vector:
            return 0.0
        
        query_count = Counter(query_words)
        query_vector = {}
        for word, count in query_count.items():
            if self.word_freq.get(word, 0) > 0:
                tf = count / len(query_words)
                idf = math.log(self.total_docs / self.word_freq[word])
                query_vector[word] = tf * idf
        
        dot_product = 0.0
        query_norm = 0.0
        doc_norm = 0.0
        
        for word in set(query_vector.keys()) | set(doc_vector.keys()):
            query_val = query_vector.get(word, 0.0)
            doc_val = doc_vector.get(word, 0.0)
            
            dot_product += query_val * doc_val
            query_norm += query_val * query_val
            doc_norm += doc_val * doc_val
        
        if query_norm == 0 or doc_norm == 0:
            return 0.0
        
        return dot_product / (math.sqrt(query_norm) * math.sqrt(doc_norm))
    
    def find_similar_chunks(self, query: str, chunks: List[Dict[str, str]], top_k: int = 5) -> List[Dict[str, str]]:
        """Find the most similar chunks using TF-IDF similarity."""
        if not chunks:
            return []
        
        if not self.doc_vectors:
            self.build_index(chunks)
        
        query_words = self.preprocess_text(query)
        
        similarities = []
        for i, chunk in enumerate(chunks):
            similarity = self.calculate_similarity(query_words, self.doc_vectors[i])
            similarities.append((i, similarity))
        
        similarities.sort(key=lambda x: x[1], reverse=True)
        
        relevant_chunks = []
        for idx, similarity in similarities[:top_k]:
            chunk = chunks[idx].copy()
            chunk['similarity'] = similarity
            relevant_chunks.append(chunk)
        
        return relevant_chunks

text_matcher = LightweightTextMatcher()

def chunk_text(text: str, chunk_size: int = 300, overlap: int = 30) -> List[str]:
    """Split text into overlapping chunks for better retrieval."""
    if 'holiday' in text.lower() and any(month in text.lower() for month in ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
        if len(text.split()) <= chunk_size * 2:
            return [text]
    
    paragraphs = text.split('\n\n')
    chunks = []
    
    for paragraph in paragraphs:
        paragraph = paragraph.strip()
        if not paragraph:
            continue
            
        if len(paragraph.split()) <= chunk_size:
            chunks.append(paragraph)
        else:
            sentences = paragraph.split('. ')
            current_chunk = ""
            
            for sentence in sentences:
                sentence = sentence.strip()
                if not sentence:
                    continue
                    
                if not sentence.endswith('.') and not sentence.endswith('!') and not sentence.endswith('?'):
                    sentence += '.'
                
                test_chunk = current_chunk + " " + sentence if current_chunk else sentence
                if len(test_chunk.split()) <= chunk_size:
                    current_chunk = test_chunk
                else:
                    if current_chunk:
                        chunks.append(current_chunk.strip())
                    current_chunk = sentence
            
            if current_chunk:
                chunks.append(current_chunk.strip())
    
    return chunks

def preprocess_context(context: str) -> List[Dict[str, str]]:
    """Parse context into document chunks with metadata."""
    chunks = []
    current_doc = None
    
    for line in context.split('\n'):
        if line.startswith('=== ') and line.endswith(' ==='):
            current_doc = line.strip('=== ')
        elif line.strip() and current_doc:
            doc_chunks = chunk_text(line.strip())
            for chunk in doc_chunks:
                chunks.append({
                    'text': chunk,
                    'source': current_doc,
                    'combined': f"From {current_doc}: {chunk}"
                })
    
    return chunks

def retrieve_relevant_chunks(question: str, chunks: List[Dict[str, str]], top_k: int = 5) -> List[Dict[str, str]]:
    """Use lightweight TF-IDF similarity to find the most relevant chunks."""
    if not chunks:
        return []
    
    try:
        relevant_chunks = text_matcher.find_similar_chunks(question, chunks, top_k)
        
        question_lower = question.lower()
        if any(word in question_lower for word in ['holiday', 'holidays', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
            relevant_chunks = [chunk for chunk in relevant_chunks if chunk['similarity'] > 0.0001]
        else:
            relevant_chunks = [chunk for chunk in relevant_chunks if chunk['similarity'] > 0.001]
        
        if relevant_chunks:
            return relevant_chunks
        else:
            logger.warning("No chunks found with TF-IDF, falling back to keyword matching")
            
    except Exception as e:
        logger.warning(f"TF-IDF search failed, falling back to keyword matching: {e}")
    
    question_words = set(question.lower().split())
    
    scored_chunks = []
    for chunk in chunks:
        chunk_words = set(chunk['text'].lower().split())
        overlap = len(question_words.intersection(chunk_words))
        
        if any(word in question.lower() for word in ['holiday', 'holidays', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
            if any(word in chunk['text'].lower() for word in ['holiday', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
                overlap += 2
        
        scored_chunks.append((chunk, overlap))
    
    scored_chunks.sort(key=lambda x: x[1], reverse=True)
    
    relevant_chunks = []
    for chunk, score in scored_chunks[:top_k]:
        chunk_copy = chunk.copy()
        chunk_copy['similarity'] = score / len(question_words) if question_words else 0
        relevant_chunks.append(chunk_copy)
    
    return relevant_chunks

def create_rag_prompt(question: str, relevant_chunks: List[Dict[str, str]]) -> str:
    """Create a RAG prompt with only the most relevant document passages."""
    context_text = "\n\n".join([
        f"**{chunk['source']}**:\n{chunk['text']}"
        for chunk in relevant_chunks
    ])
    
    if any(word in question.lower() for word in ['holiday', 'holidays', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
        prompt = f"""Answer the question using ONLY the information provided below. For holiday questions, provide the specific dates and details mentioned in the documents.

DOCUMENTS:
{context_text}

QUESTION: {question}

ANSWER:"""
    else:
        prompt = f"""Answer the question using ONLY the information provided below. Be concise and provide specific details when available.

DOCUMENTS:
{context_text}

QUESTION: {question}

ANSWER:"""
    
    return prompt

@app.route('/')
def index():
    """Serve the main application page."""
    return send_from_directory('static', 'index.html')

@app.route('/<path:filename>')
def static_files(filename):
    """Serve static files (CSS, JS, images, etc.)."""
    return send_from_directory('static', filename)

@app.route('/health', methods=['GET'])
def health_check():
    """Simple health check endpoint."""
    return jsonify({
        'status': 'healthy',
        'service': 'Wiki Concierge Backend',
        'gemini_configured': bool(GEMINI_API_KEY),
        'gemini_model_loaded': model is not None,
        'text_matcher': 'TF-IDF'
    })

@app.route('/chat', methods=['POST', 'OPTIONS'])
def chat():
    """Main chat endpoint that processes user questions."""
    # Handle OPTIONS request for CORS preflight
    if request.method == 'OPTIONS':
        response = jsonify({'status': 'ok'})
        response.headers.add('Access-Control-Allow-Origin', '*')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
        response.headers.add('Access-Control-Allow-Methods', 'POST')
        return response
    
    try:
        logger.info("Received chat request")
        
        # Check if model is initialized
        if model is None:
            logger.error("Gemini model not initialized - API key missing or invalid")
            return jsonify({
                'error': 'AI model not initialized. Please check server configuration.'
            }), 500
        
        # Validate request
        if not request.is_json:
            logger.error("Request is not JSON")
            return jsonify({'error': 'Request must be JSON'}), 400
        
        data = request.get_json()
        logger.debug(f"Request data keys: {data.keys()}")
        
        # Extract and validate required fields
        question = data.get('question', '').strip()
        context = data.get('context', '').strip()
        
        if not question:
            logger.error("No question provided")
            return jsonify({'error': 'Question is required'}), 400
        
        if not context:
            logger.error("No context provided")
            return jsonify({
                'error': 'No context provided. Please upload documents first.'
            }), 400
        
        logger.info(f"Processing question: '{question[:50]}...' with context length: {len(context)}")
        
        # Preprocess context into chunks
        chunks = preprocess_context(context)
        logger.info(f"Preprocessed context into {len(chunks)} chunks")
        
        if not chunks:
            logger.error("No readable content in context")
            return jsonify({
                'error': 'No readable content found in uploaded documents.'
            }), 400
        
        # Limit chunks for memory efficiency
        if len(chunks) > 100:
            logger.info(f"Limiting chunks from {len(chunks)} to 100")
            chunks = chunks[:100]
        
        # Retrieve relevant chunks
        question_lower = question.lower()
        if any(word in question_lower for word in ['holiday', 'holidays', 'january', 'february', 'march']):
            top_k = 5
        else:
            top_k = 3
            
        relevant_chunks = retrieve_relevant_chunks(question, chunks, top_k=top_k)
        logger.info(f"Retrieved {len(relevant_chunks)} relevant chunks")
        
        if not relevant_chunks:
            logger.warning("No relevant chunks found")
            return jsonify({
                'error': 'Could not find relevant information in the documents.'
            }), 400
        
        # Create RAG prompt
        prompt = create_rag_prompt(question, relevant_chunks)
        
        prompt_length = len(prompt)
        estimated_tokens = prompt_length // 4
        logger.info(f"Prompt length: {prompt_length} chars (~{estimated_tokens} tokens)")
        
        # Make API call to Gemini
        try:
            logger.info("Calling Gemini API...")
            response = model.generate_content(prompt)
            
            if response.text:
                ai_response = response.text.strip()
                logger.info(f"Got response from Gemini: {len(ai_response)} characters")
            else:
                logger.warning("Empty response from Gemini")
                ai_response = "I apologize, but I wasn't able to generate a response. Please try rephrasing your question."
            
            sources = list(set([chunk['source'] for chunk in relevant_chunks]))
            
            return jsonify({
                'answer': ai_response,
                'sources': sources,
                'status': 'success',
                'chunks_used': len(relevant_chunks),
                'total_chunks': len(chunks)
            })
            
        except Exception as gemini_error:
            logger.error(f"Gemini API error: {gemini_error}", exc_info=True)
            
            error_message = str(gemini_error)
            if 'quota' in error_message.lower():
                return jsonify({
                    'error': 'API quota exceeded. Please try again tomorrow.'
                }), 429
            elif 'safety' in error_message.lower():
                return jsonify({
                    'error': 'Content was blocked by safety filters. Please rephrase your question.'
                }), 400
            else:
                return jsonify({
                    'error': f'AI service error: {error_message}'
                }), 500
                
    except Exception as e:
        logger.error(f"Unexpected error in chat endpoint: {e}", exc_info=True)
        return jsonify({
            'error': f'Server error: {str(e)}'
        }), 500

@app.errorhandler(404)
def not_found(error):
    """Handle 404 errors."""
    return jsonify({'error': 'Endpoint not found'}), 404

@app.errorhandler(500)
def internal_error(error):
    """Handle 500 errors."""
    logger.error(f"Internal server error: {error}")
    return jsonify({'error': 'Internal server error'}), 500

if __name__ == '__main__':
    port = int(os.getenv('PORT', 5000))
    debug = os.getenv('FLASK_ENV') == 'development'
    
    logger.info(f"Starting WikiBot backend on port {port}")
    logger.info(f"Debug mode: {debug}")
    logger.info(f"Gemini API Key configured: {bool(GEMINI_API_KEY)}")
    
    app.run(
        host='0.0.0.0',
        port=port,
        debug=debug
    )