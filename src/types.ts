export interface Employee {
  employeeId: string;
  employeeName: string;
  companyName: string;
  slackChannelId: string;
  slackUserId: string;
  channelDisplayName?: string;
}

export interface BroadcastResult {
  employeeId: string;
  employeeName: string;
  companyName: string;
  slackChannelId: string;
  slackUserId: string;
  success: boolean;
  errorMessage?: string;
  slackMessageTs?: string;
}
