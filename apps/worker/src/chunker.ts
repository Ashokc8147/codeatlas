import Parser from 'tree-sitter';
import JavaScript from 'tree-sitter-javascript';
import TypeScript from 'tree-sitter-typescript';
import Python from 'tree-sitter-python';
import { v4 as uuidv4 } from 'uuid';
import type { CodeChunk, CodeEdge } from '@codeatlas/shared';
import { detectLanguage } from '@codeatlas/shared';

const tsLang = TypeScript.typescript;
const tsxLang = TypeScript.tsx;

interface ParsedChunk extends CodeChunk {
  imports: string[];
}

function getLanguage(ext: string): Parser.Language | null {
  switch (ext) {
    case '.js':
    case '.jsx':
    case '.mjs':
    case '.cjs':
      return JavaScript as unknown as Parser.Language;
    case '.ts':
      return tsLang as unknown as Parser.Language;
    case '.tsx':
      return tsxLang as unknown as Parser.Language;
    case '.py':
      return Python as unknown as Parser.Language;
    default:
      return null;
  }
}

function extractImports(source: string, ext: string): string[] {
  const imports: string[] = [];
  if (['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'].includes(ext)) {
    const importRegex = /import\s+(?:[\w*{}\s,]+\s+from\s+)?['"]([^'"]+)['"]/g;
    const requireRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    let match;
    while ((match = importRegex.exec(source)) !== null) imports.push(match[1]);
    while ((match = requireRegex.exec(source)) !== null) imports.push(match[1]);
  } else if (ext === '.py') {
    const pyImport = /(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/g;
    let match;
    while ((match = pyImport.exec(source)) !== null) imports.push(match[1] ?? match[2]);
  }
  return imports;
}

function getNodeName(node: Parser.SyntaxNode): string {
  const nameNode = node.childForFieldName('name');
  if (nameNode) return nameNode.text;

  if (node.parent?.type === 'variable_declarator') {
    const varName = node.parent.childForFieldName('name');
    if (varName) return varName.text;
  }
  if (node.parent?.type === 'lexical_declaration' || node.parent?.type === 'export_statement') {
    for (const child of node.parent.children) {
      if (child.type === 'variable_declarator') {
        const n = child.childForFieldName('name');
        if (n) return n.text;
      }
    }
  }
  return 'anonymous';
}

function mapCaptureType(captureName: string): CodeChunk['nodeType'] {
  if (captureName.includes('class')) return 'class';
  if (captureName.includes('method')) return 'method';
  if (captureName.includes('interface')) return 'interface';
  if (captureName.includes('function') || captureName.includes('arrow')) return 'function';
  return 'module';
}

export function chunkFile(
  sourceCode: string,
  filePath: string,
  repositoryId: string,
): { chunks: ParsedChunk[]; edges: CodeEdge[] } {
  const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
  const language = getLanguage(ext);
  const fileImports = extractImports(sourceCode, ext);
  const edges: CodeEdge[] = [];

  if (!language) {
    return {
      chunks: [createFileChunk(sourceCode, filePath, repositoryId, fileImports)],
      edges: fileImports.map((imp) => ({
        sourceName: filePath,
        targetName: imp,
        edgeType: 'imports' as const,
        sourceFile: filePath,
      })),
    };
  }

  try {
    const parser = new Parser();
    parser.setLanguage(language);
    const tree = parser.parse(sourceCode);

    const queryStrings: Record<string, string> = {
      js: `
        (class_declaration) @class
        (function_declaration) @function
        (method_definition) @method
        (arrow_function) @arrow
        (interface_declaration) @interface
      `,
      py: `
        (class_definition) @class
        (function_definition) @function
      `,
    };

    const queryStr = ext === '.py' ? queryStrings.py : queryStrings.js;
    const query = new Parser.Query(language, queryStr);
    const matches = query.matches(tree.rootNode);
    const chunks: ParsedChunk[] = [];

    for (const match of matches) {
      const capture = match.captures[0];
      const node = capture.node;
      const nodeName = getNodeName(node);

      chunks.push({
        vectorId: uuidv4(),
        repositoryId,
        filePath,
        nodeType: mapCaptureType(capture.name),
        nodeName,
        content: node.text,
        startLine: node.startPosition.row + 1,
        endLine: node.endPosition.row + 1,
        language: detectLanguage(filePath),
        imports: fileImports,
      });

      for (const imp of fileImports) {
        edges.push({
          sourceName: nodeName,
          targetName: imp,
          edgeType: 'imports',
          sourceFile: filePath,
        });
      }
    }

    if (chunks.length === 0) {
      return {
        chunks: [createFileChunk(sourceCode, filePath, repositoryId, fileImports)],
        edges: fileImports.map((imp) => ({
          sourceName: filePath,
          targetName: imp,
          edgeType: 'imports' as const,
          sourceFile: filePath,
        })),
      };
    }

    return { chunks, edges };
  } catch {
    return {
      chunks: [createFileChunk(sourceCode, filePath, repositoryId, fileImports)],
      edges: fileImports.map((imp) => ({
        sourceName: filePath,
        targetName: imp,
        edgeType: 'imports' as const,
        sourceFile: filePath,
      })),
    };
  }
}

function createFileChunk(
  sourceCode: string,
  filePath: string,
  repositoryId: string,
  imports: string[],
): ParsedChunk {
  const lines = sourceCode.split('\n');
  const maxLines = 200;
  const content = lines.length > maxLines
    ? lines.slice(0, maxLines).join('\n') + '\n// ... truncated ...'
    : sourceCode;

  return {
    vectorId: uuidv4(),
    repositoryId,
    filePath,
    nodeType: 'file',
    nodeName: filePath.split('/').pop() ?? filePath,
    content,
    startLine: 1,
    endLine: lines.length,
    language: detectLanguage(filePath),
    imports,
  };
}

export function chunkLargeFile(
  sourceCode: string,
  filePath: string,
  repositoryId: string,
  maxChunkLines = 150,
): ParsedChunk[] {
  const lines = sourceCode.split('\n');
  if (lines.length <= maxChunkLines) {
    return chunkFile(sourceCode, filePath, repositoryId).chunks;
  }

  const chunks: ParsedChunk[] = [];
  for (let i = 0; i < lines.length; i += maxChunkLines) {
    const slice = lines.slice(i, i + maxChunkLines);
    chunks.push({
      vectorId: uuidv4(),
      repositoryId,
      filePath,
      nodeType: 'file',
      nodeName: `${filePath.split('/').pop()}_part${Math.floor(i / maxChunkLines) + 1}`,
      content: slice.join('\n'),
      startLine: i + 1,
      endLine: i + slice.length,
      language: detectLanguage(filePath),
      imports: [],
    });
  }
  return chunks;
}
