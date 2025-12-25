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
  
  // Model selection based on features
  const modelName = 'gemini-3-pro-preview';
  
  const config: any = {
    // Basic config
  };

  if (useThinking) {
    config.thinkingConfig = { thinkingBudget: 32768 }; // Max for Pro
  }

  try {
    // Construct a context-aware prompt
    const systemInstruction = `你是一个 LicenseGuard AI 系统的智能助手。
    你需要帮助用户理解软件授权、JWT、Node.js 安全性，并验证授权文档。
    请务必使用中文回答，保持专业、简洁和乐于助人。`;

    const chat = ai.chats.create({
      model: modelName,
      config: {
        ...config,
        systemInstruction,
      }
    });

    // Send simple message for now as this is a single turn wrapper
    // In a real app we would maintain the chat object state
    const response = await chat.sendMessage({ message: prompt });
    
    return response.text || "我无法生成回复。";
  } catch (error) {
    console.error("Gemini Chat Error:", error);
    return "抱歉，连接 AI 服务时发生错误。";
  }
};

export const analyzeLicenseImage = async (base64Image: string, mimeType: string): Promise<string> => {
  const ai = getAIClient();
  const modelName = 'gemini-3-pro-preview';

  try {
    const response = await ai.models.generateContent({
      model: modelName,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Image
            }
          },
          {
            text: "分析这张图片。如果它是软件授权密钥、合同或技术文档，请总结关键条款、截止日期和有效方。如果无关，请直接说明。请使用中文回答。"
          }
        ]
      },
      config: {
        thinkingConfig: { thinkingBudget: 1024 } // Small thinking budget for analysis
      }
    });

    return response.text || "未生成分析结果。";
  } catch (error) {
    console.error("Gemini Vision Error:", error);
    return "分析图片失败。";
  }
};