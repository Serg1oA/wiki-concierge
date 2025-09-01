"""
WikiBot Flask App - AI-Powered Company Wiki Chatbot
A complete web application with static file serving and Gemini API integration.
Optimized for Render free tier deployment with lightweight text matching.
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

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize Flask app with static folder configuration
app = Flask(__name__, 
            static_folder='static',
            template_folder='templates')

# No CORS needed since frontend and backend are served from same domain

# Configure Gemini API
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
if not GEMINI_API_KEY:
    logger.error("GEMINI_API_KEY environment variable is not set!")
    raise ValueError("GEMINI_API_KEY must be provided as an environment variable")

genai.configure(api_key=GEMINI_API_KEY)

# Initialize Gemini model (using Gemini 2.0 Flash)
try:
    model = genai.GenerativeModel('gemini-2.0-flash-exp')
    logger.info("Gemini 2.0 Flash model initialized successfully")
except Exception as e:
    logger.error(f"Failed to initialize Gemini model: {e}")
    raise

class LightweightTextMatcher:
    """
    Lightweight text matching using TF-IDF and simple similarity metrics.
    Suitable for Render free tier with 256MB RAM.
    """
    
    def __init__(self):
        self.word_freq = defaultdict(int)
        self.total_docs = 0
        self.doc_vectors = {}
        
    def preprocess_text(self, text: str) -> List[str]:
        """Simple text preprocessing - lowercase and basic tokenization."""
        # Remove special characters and convert to lowercase
        text = re.sub(r'[^\w\s]', ' ', text.lower())
        # Split into words and filter out very short words
        words = [word for word in text.split() if len(word) > 2]
        return words
    
    def build_index(self, chunks: List[Dict[str, str]]):
        """Build a simple TF-IDF index for the chunks."""
        self.total_docs = len(chunks)
        self.word_freq.clear()
        self.doc_vectors.clear()
        
        # Count word frequencies across all documents
        for chunk in chunks:
            words = self.preprocess_text(chunk['combined'])
            unique_words = set(words)
            for word in unique_words:
                self.word_freq[word] += 1
        
        # Build document vectors
        for i, chunk in enumerate(chunks):
            words = self.preprocess_text(chunk['combined'])
            word_count = Counter(words)
            
            # Calculate TF-IDF weights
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
        
        # Create query vector
        query_count = Counter(query_words)
        query_vector = {}
        for word, count in query_count.items():
            if self.word_freq.get(word, 0) > 0:
                tf = count / len(query_words)
                idf = math.log(self.total_docs / self.word_freq[word])
                query_vector[word] = tf * idf
        
        # Calculate cosine similarity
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
        
        # Build index if not already built
        if not self.doc_vectors:
            self.build_index(chunks)
        
        # Preprocess query
        query_words = self.preprocess_text(query)
        
        # Calculate similarities
        similarities = []
        for i, chunk in enumerate(chunks):
            similarity = self.calculate_similarity(query_words, self.doc_vectors[i])
            similarities.append((i, similarity))
        
        # Sort by similarity and return top-k
        similarities.sort(key=lambda x: x[1], reverse=True)
        
        relevant_chunks = []
        for idx, similarity in similarities[:top_k]:
            chunk = chunks[idx].copy()
            chunk['similarity'] = similarity
            relevant_chunks.append(chunk)
        
        return relevant_chunks

# Initialize the lightweight text matcher
text_matcher = LightweightTextMatcher()

def chunk_text(text: str, chunk_size: int = 300, overlap: int = 30) -> List[str]:
    """
    Split text into overlapping chunks for better retrieval.
    Smart chunking that tries to keep related content together.
    """
    # Special handling for holiday schedules - keep the entire holiday list together
    if 'holiday' in text.lower() and any(month in text.lower() for month in ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
        # For holiday documents, keep the entire content as one chunk to preserve the list
        if len(text.split()) <= chunk_size * 2:  # Allow larger chunks for holiday info
            return [text]
    
    # First, try to split by paragraphs to keep related content together
    paragraphs = text.split('\n\n')
    chunks = []
    
    for paragraph in paragraphs:
        paragraph = paragraph.strip()
        if not paragraph:
            continue
            
        # If paragraph is small enough, keep it as one chunk
        if len(paragraph.split()) <= chunk_size:
            chunks.append(paragraph)
        else:
            # If paragraph is too large, split it by sentences
            sentences = paragraph.split('. ')
            current_chunk = ""
            
            for sentence in sentences:
                sentence = sentence.strip()
                if not sentence:
                    continue
                    
                # Add period back if it was removed by split
                if not sentence.endswith('.') and not sentence.endswith('!') and not sentence.endswith('?'):
                    sentence += '.'
                
                # Check if adding this sentence would exceed chunk size
                test_chunk = current_chunk + " " + sentence if current_chunk else sentence
                if len(test_chunk.split()) <= chunk_size:
                    current_chunk = test_chunk
                else:
                    # Save current chunk and start new one
                    if current_chunk:
                        chunks.append(current_chunk.strip())
                    current_chunk = sentence
            
            # Add the last chunk
            if current_chunk:
                chunks.append(current_chunk.strip())
    
    return chunks

def preprocess_context(context: str) -> List[Dict[str, str]]:
    """
    Parse context into document chunks with metadata.
    """
    chunks = []
    current_doc = None
    
    for line in context.split('\n'):
        # Check for document headers
        if line.startswith('=== ') and line.endswith(' ==='):
            current_doc = line.strip('=== ')
        elif line.strip() and current_doc:
            # Split document content into chunks
            doc_chunks = chunk_text(line.strip())
            for chunk in doc_chunks:
                chunks.append({
                    'text': chunk,
                    'source': current_doc,
                    'combined': f"From {current_doc}: {chunk}"
                })
    
    return chunks

def retrieve_relevant_chunks(question: str, chunks: List[Dict[str, str]], top_k: int = 5) -> List[Dict[str, str]]:
    """
    Use lightweight TF-IDF similarity to find the most relevant chunks.
    Falls back to simple keyword matching if needed.
    """
    if not chunks:
        return []
    
    try:
        # Use lightweight TF-IDF matching
        relevant_chunks = text_matcher.find_similar_chunks(question, chunks, top_k)
        
        # Filter out chunks with very low similarity (more lenient for holiday questions)
        question_lower = question.lower()
        if any(word in question_lower for word in ['holiday', 'holidays', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
            # Very lenient threshold for holiday questions to ensure we capture holiday info
            relevant_chunks = [chunk for chunk in relevant_chunks if chunk['similarity'] > 0.0001]
        else:
            relevant_chunks = [chunk for chunk in relevant_chunks if chunk['similarity'] > 0.001]
        
        if relevant_chunks:
            return relevant_chunks
        else:
            logger.warning("No chunks found with TF-IDF, falling back to keyword matching")
            
    except Exception as e:
        logger.warning(f"TF-IDF search failed, falling back to keyword matching: {e}")
    
    # Fallback to simple keyword matching
    question_words = set(question.lower().split())
    
    scored_chunks = []
    for chunk in chunks:
        chunk_words = set(chunk['text'].lower().split())
        overlap = len(question_words.intersection(chunk_words))
        
        # Bonus points for holiday-related content when asking about holidays
        if any(word in question.lower() for word in ['holiday', 'holidays', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
            if any(word in chunk['text'].lower() for word in ['holiday', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
                overlap += 2  # Bonus points for holiday content
        
        scored_chunks.append((chunk, overlap))
    
    # Sort by overlap score and take top-k
    scored_chunks.sort(key=lambda x: x[1], reverse=True)
    
    relevant_chunks = []
    for chunk, score in scored_chunks[:top_k]:
        chunk_copy = chunk.copy()
        chunk_copy['similarity'] = score / len(question_words) if question_words else 0
        relevant_chunks.append(chunk_copy)
    
    return relevant_chunks

def create_rag_prompt(question: str, relevant_chunks: List[Dict[str, str]]) -> str:
    """
    Create a RAG prompt with only the most relevant document passages.
    """
    context_text = "\n\n".join([
        f"**{chunk['source']}**:\n{chunk['text']}"
        for chunk in relevant_chunks
    ])
    
    # Special prompt for holiday questions to ensure specific dates are extracted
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
        'service': 'Wiki Concierge Backend (Lightweight)',
        'gemini_configured': bool(GEMINI_API_KEY),
        'text_matcher': 'TF-IDF',
        'optimized_for': 'Render Free Tier (256MB RAM)'
    })

@app.route('/chat', methods=['POST'])
def chat():
    """
    Main chat endpoint that processes user questions with document context
    and returns AI-generated responses using Gemini.
    """
    try:
        # Validate request
        if not request.is_json:
            return jsonify({'error': 'Request must be JSON'}), 400
        
        data = request.get_json()
        
        # Extract and validate required fields
        question = data.get('question', '').strip()
        context = data.get('context', '').strip()
        
        if not question:
            return jsonify({'error': 'Question is required'}), 400
        
        if not context:
            return jsonify({
                'error': 'No context provided. Please upload documents first.'
            }), 400
        
        # Log request (without sensitive data)
        logger.info(f"Processing chat request - Question length: {len(question)}, Context length: {len(context)}")
        
        # Preprocess context into chunks
        chunks = preprocess_context(context)
        logger.info(f"Preprocessed context into {len(chunks)} chunks")
        
        if not chunks:
            return jsonify({
                'error': 'No readable content found in uploaded documents.'
            }), 400
        
        # Limit chunks for memory efficiency on free tier
        if len(chunks) > 100:
            logger.info(f"Limiting chunks from {len(chunks)} to 100 for memory efficiency")
            chunks = chunks[:100]
        
        # Retrieve most relevant chunks using RAG (optimized for free tier)
        # For holiday questions, get more chunks to ensure we capture the full holiday list
        question_lower = question.lower()
        if any(word in question_lower for word in ['holiday', 'holidays', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
            top_k = 5  # More chunks for holiday questions
        else:
            top_k = 3  # Standard for other questions
            
        relevant_chunks = retrieve_relevant_chunks(question, chunks, top_k=top_k)
        logger.info(f"Retrieved {len(relevant_chunks)} relevant chunks")
        
        # Debug: Log chunk details for holiday questions
        if any(word in question.lower() for word in ['holiday', 'holidays', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']):
            for i, chunk in enumerate(relevant_chunks):
                logger.info(f"Holiday chunk {i+1}: source='{chunk['source']}', similarity={chunk.get('similarity', 'N/A')}, text_preview='{chunk['text'][:100]}...'")
        
        # Create RAG prompt with only relevant passages
        prompt = create_rag_prompt(question, relevant_chunks)
        
        # Log prompt length for monitoring (rough token estimate: 1 token ≈ 4 characters)
        prompt_length = len(prompt)
        estimated_tokens = prompt_length // 4
        logger.info(f"Prompt length: {prompt_length} chars, estimated tokens: {estimated_tokens}")
        
        # Safety check for free tier limits (roughly 32K tokens input limit)
        if estimated_tokens > 30000:
            logger.warning(f"Prompt may exceed free tier limits: {estimated_tokens} tokens")
            # Reduce chunks further if needed
            if len(relevant_chunks) > 2:
                relevant_chunks = relevant_chunks[:2]
                prompt = create_rag_prompt(question, relevant_chunks)
                logger.info("Reduced chunks to 2 for token efficiency")
        elif estimated_tokens > 20000:
            logger.info(f"Prompt size: {estimated_tokens} tokens (within limits but large)")
        
        # Make API call to Gemini 2.0 Flash
        try:
            response = model.generate_content(prompt)
            
            # Extract the response text
            if response.text:
                ai_response = response.text.strip()
            else:
                ai_response = "I apologize, but I wasn't able to generate a response. Please try rephrasing your question."
            
            # Extract sources from relevant chunks
            sources = list(set([chunk['source'] for chunk in relevant_chunks]))
            
            logger.info(f"Successfully generated response - Length: {len(ai_response)}, Sources: {len(sources)}")
            
            return jsonify({
                'answer': ai_response,
                'sources': sources,
                'status': 'success',
                'chunks_used': len(relevant_chunks),
                'total_chunks': len(chunks)
            })
            
        except Exception as gemini_error:
            logger.error(f"Gemini API error: {gemini_error}")
            
            # Handle specific Gemini API errors
            error_message = str(gemini_error)
            if 'quota' in error_message.lower():
                return jsonify({
                    'error': 'API quota exceeded. Please try again later.'
                }), 429
            elif 'safety' in error_message.lower():
                return jsonify({
                    'error': 'Content was blocked by safety filters. Please rephrase your question.'
                }), 400
            else:
                return jsonify({
                    'error': 'Unable to generate response. Please try again.'
                }), 500
                
    except Exception as e:
        logger.error(f"Unexpected error in chat endpoint: {e}")
        return jsonify({
            'error': 'An unexpected error occurred. Please try again.'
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
    # Configuration for development and production
    port = int(os.getenv('PORT', 5000))
    debug = os.getenv('FLASK_ENV') == 'development'
    
    logger.info(f"Starting WikiBot backend on port {port}")
    logger.info(f"Debug mode: {debug}")
    
    app.run(
        host='0.0.0.0',
        port=port,
        debug=debug
    )