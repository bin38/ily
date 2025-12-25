import { GoogleGenAI } from "@google/genai";

const getAIClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("环境变量中未找到 API 密钥。");
  }
  return new GoogleGenAI({ apiKey });
};

export const generateChatResponse = async (
  prompt: string, 
  history: string[], 
  useThinking: boolean = false
): Promise<string> => {
  const ai = getAIClient();
  
  // Requirement 1 & 3: Fast AI vs Thinking Mode
  // Fast: gemini-2.5-flash-lite
  // Thinking: gemini-3-pro-preview with budget
  const modelName = useThinking ? 'gemini-3-pro-preview' : 'gemini-2.5-flash-lite-preview-02-05';
  
  const config: any = {};

  if (useThinking) {
    // Requirement: Set thinkingBudget to 32768, do not set maxOutputTokens
    config.thinkingConfig = { thinkingBudget: 32768 };
  } 

  try {
    const systemInstruction = `你是一个 LicenseGuard AI 系统的智能助手。
    你需要帮助用户理解软件授权、JWT、Node.js 安全性，并验证授权文档。
    ${useThinking ? "请进行深度思考，分析问题的潜在逻辑漏洞和安全风险。" : "请快速、简洁地回答用户问题。"}
    请务必使用中文回答。`;

    const chat = ai.chats.create({
      model: modelName,
      config: {
        ...config,
        systemInstruction,
      }
    });

    const response = await chat.sendMessage({ message: prompt });
    
    return response.text || "我无法生成回复。";
  } catch (error) {
    console.error("Gemini Chat Error:", error);
    return "抱歉，连接 AI 服务时发生错误。请检查 API Key 或网络连接。";
  }
};

export const analyzeMedia = async (base64Data: string, mimeType: string): Promise<string> => {
  const ai = getAIClient();
  const isVideo = mimeType.startsWith('video/');
  
  // Requirement 2: Video understanding MUST use gemini-3-pro-preview
  // For images, we can default to flash for speed, or pro for quality. Let's use Pro for consistency in "Analysis".
  const modelName = 'gemini-3-pro-preview'; 

  try {
    const promptText = isVideo 
      ? "分析这段视频。这可能是一段软件授权操作、报错录屏或技术演示。请提取关键步骤、出现的错误代码或授权信息。请使用中文总结。"
      : "分析这张图片。如果它是软件授权密钥、合同或技术文档，请总结关键条款、截止日期和有效方。如果无关，请直接说明。请使用中文回答。";

    const response = await ai.models.generateContent({
      model: modelName,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Data
            }
          },
          {
            text: promptText
          }
        ]
      },
      // Note: Thinking config is optional for vision/video, but can be helpful for complex extraction.
      // We'll set a small budget if it's Gemini 3 Pro to enhance accuracy.
      config: {
        thinkingConfig: { thinkingBudget: 2048 }
      }
    });

    return response.text || "未生成分析结果。";
  } catch (error) {
    console.error("Gemini Vision/Video Error:", error);
    return `分析媒体文件失败: ${(error as Error).message}`;
  }
};