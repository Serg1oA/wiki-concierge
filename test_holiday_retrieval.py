#!/usr/bin/env python3
"""
Test script to verify holiday retrieval improvements
"""

import sys
import os
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app import chunk_text, preprocess_context, retrieve_relevant_chunks, create_rag_prompt

def test_holiday_retrieval():
    """Test holiday information retrieval"""
    
    # Sample holiday document content (from demo-files.js)
    holiday_content = """Demo-Inc. Official Company Holiday Schedule 2026
This document outlines the official paid company holidays for all full-time Demo-Inc. employees in the calendar year 2026. We believe in providing our team with time to rest, recharge, and spend time with loved ones.

Observed Holidays (Offices Closed)
• New Year's Day: Friday, January 1
• Martin Luther King Jr. Day: Monday, January 18
• Memorial Day: Monday, May 31
• Independence Day: Monday, July 5 (Observed)
• Labor Day: Monday, September 7
• Columbus Day: Monday, October 12
• Veterans Day: Wednesday, November 11
• Thanksgiving Day: Thursday, November 26
• Christmas Day: Friday, December 25

Additional Information:
- All holidays are paid time off
- If a holiday falls on a weekend, the following Monday will be observed
- Employees working on holidays receive double pay
- Holiday schedule is subject to change with 30 days notice

For questions about holiday policies, contact HR at hr@demo-inc.com"""

    # Create context with holiday document
    context = f"=== DemoInc_Holiday_Schedule_2026.pdf ===\n{holiday_content}"
    
    print("Testing holiday retrieval improvements...")
    print("=" * 50)
    
    # Test chunking
    print("1. Testing chunking function:")
    chunks = chunk_text(holiday_content)
    print(f"   Created {len(chunks)} chunks")
    for i, chunk in enumerate(chunks):
        print(f"   Chunk {i+1}: {len(chunk.split())} words")
        print(f"   Preview: {chunk[:100]}...")
    
    # Test preprocessing
    print("\n2. Testing preprocessing:")
    processed_chunks = preprocess_context(context)
    print(f"   Created {len(processed_chunks)} processed chunks")
    for i, chunk in enumerate(processed_chunks):
        print(f"   Chunk {i+1}: source='{chunk['source']}', text_preview='{chunk['text'][:100]}...'")
    
    # Test retrieval for July holiday question
    print("\n3. Testing retrieval for 'What holidays will we have in July 2026?':")
    question = "What holidays will we have in July 2026?"
    relevant_chunks = retrieve_relevant_chunks(question, processed_chunks, top_k=5)
    print(f"   Retrieved {len(relevant_chunks)} relevant chunks")
    for i, chunk in enumerate(relevant_chunks):
        print(f"   Chunk {i+1}: source='{chunk['source']}', similarity={chunk.get('similarity', 'N/A')}")
        print(f"   Text: {chunk['text'][:200]}...")
    
    # Test RAG prompt creation
    print("\n4. Testing RAG prompt creation:")
    prompt = create_rag_prompt(question, relevant_chunks)
    print(f"   Prompt length: {len(prompt)} characters")
    print(f"   Prompt preview: {prompt[:500]}...")
    
    # Test January holiday question
    print("\n5. Testing retrieval for 'Do we have any holidays in January 2026?':")
    question2 = "Do we have any holidays in January 2026?"
    relevant_chunks2 = retrieve_relevant_chunks(question2, processed_chunks, top_k=5)
    print(f"   Retrieved {len(relevant_chunks2)} relevant chunks")
    for i, chunk in enumerate(relevant_chunks2):
        print(f"   Chunk {i+1}: source='{chunk['source']}', similarity={chunk.get('similarity', 'N/A')}")
        print(f"   Text: {chunk['text'][:200]}...")
    
    print("\n" + "=" * 50)
    print("Test completed!")

if __name__ == "__main__":
    test_holiday_retrieval()
