import { GoogleGenerativeAI } from '@google/generative-ai';
import { CHAT_MODE_PROMPTS, type ChatMode } from '@codeatlas/shared';
import { env, isGeminiConfigured } from '../config.js';
import { formatContext, searchSimilarChunks, type RetrievedChunk } from './vector.js';

let genAI: GoogleGenerativeAI | null = null;

function getGenAI(): GoogleGenerativeAI {
  if (!genAI) {
    if (!isGeminiConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    genAI = new GoogleGenerativeAI(env.geminiApiKey);
  }
  return genAI;
}

export interface ChatResponse {
  content: string;
  citations: Array<{ filePath: string; startLine: number; endLine: number; nodeName?: string }>;
  chunks: RetrievedChunk[];
}

export async function generateChatResponse(
  repositoryId: string,
  question: string,
  mode: ChatMode = 'default',
  repoName?: string,
): Promise<ChatResponse> {
  const chunks = await searchSimilarChunks(repositoryId, question, 8);
  const context = formatContext(chunks);

  const systemPrompt = CHAT_MODE_PROMPTS[mode];
  const prompt = `${systemPrompt}

Repository: ${repoName ?? repositoryId}

CONTEXT:
${context || 'No indexed code chunks found for this repository yet.'}

USER QUESTION:
${question}

Remember: ALWAYS cite sources as [file_path:start-end]. Do not invent code.`;

  const model = getGenAI().getGenerativeModel({
    model: 'gemini-2.0-flash',
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
  });

  const result = await model.generateContent(prompt);
  const content = result.response.text();

  const citations = chunks.map((c) => ({
    filePath: c.filePath,
    startLine: c.startLine,
    endLine: c.endLine,
    nodeName: c.nodeName,
  }));

  return { content, citations, chunks };
}

export async function* streamChatResponse(
  repositoryId: string,
  question: string,
  mode: ChatMode = 'default',
  repoName?: string,
): AsyncGenerator<string> {
  const chunks = await searchSimilarChunks(repositoryId, question, 8);
  const context = formatContext(chunks);

  const systemPrompt = CHAT_MODE_PROMPTS[mode];
  const prompt = `${systemPrompt}

Repository: ${repoName ?? repositoryId}

CONTEXT:
${context || 'No indexed code chunks found for this repository yet.'}

USER QUESTION:
${question}

Remember: ALWAYS cite sources as [file_path:start-end]. Do not invent code.`;

  const model = getGenAI().getGenerativeModel({
    model: 'gemini-2.0-flash',
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
  });

  const stream = await model.generateContentStream(prompt);
  for await (const chunk of stream.stream) {
    const text = chunk.text();
    if (text) yield text;
  }
}

export async function explainFunction(
  repositoryId: string,
  filePath: string,
  functionName: string,
  startLine: number,
  endLine: number,
  code: string,
): Promise<string> {
  const prompt = `You are an expert software engineer. Explain this code function in detail.

File: ${filePath}
Function: ${functionName}
Lines: ${startLine}-${endLine}

Code:
${code}

Provide:
1. Purpose
2. Inputs/Outputs
3. Dependencies
4. Possible bugs or edge cases
5. Improvement suggestions

Be concise and technical.`;

  const model = getGenAI().getGenerativeModel({ model: 'gemini-2.0-flash' });
  const result = await model.generateContent(prompt);
  return result.response.text();
}

export async function generateDocumentation(
  repositoryId: string,
  repoName: string,
  analyticsSummary: string,
): Promise<string> {
  const chunks = await searchSimilarChunks(
    repositoryId,
    'main entry point architecture routes services models configuration',
    12,
  );
  const context = formatContext(chunks);

  const prompt = `Generate comprehensive technical documentation for repository "${repoName}".

Analytics Summary:
${analyticsSummary}

Code Context:
${context}

Create documentation with these sections:
# Overview
# Architecture
# Tech Stack
# Key Components
# API Surface (if applicable)
# Data Flow
# Getting Started
# Deployment Notes

Use markdown formatting. Cite code as [file_path:start-end].`;

  const model = getGenAI().getGenerativeModel({ model: 'gemini-2.0-flash' });
  const result = await model.generateContent(prompt);
  return result.response.text();
}

export async function generateRecruiterSummary(
  repositoryId: string,
  repoName: string,
  analyticsSummary: string,
): Promise<string> {
  const chunks = await searchSimilarChunks(
    repositoryId,
    'architecture authentication database api middleware deployment testing',
    10,
  );
  const context = formatContext(chunks);

  const prompt = `${CHAT_MODE_PROMPTS.recruiter}

Repository: ${repoName}
Analytics: ${analyticsSummary}
Code Context: ${context}`;

  const model = getGenAI().getGenerativeModel({ model: 'gemini-2.0-flash' });
  const result = await model.generateContent(prompt);
  return result.response.text();
}
