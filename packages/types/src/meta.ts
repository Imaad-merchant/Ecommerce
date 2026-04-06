export interface MetaAdAccount {
  id: string;
  name: string;
  currency: string;
  timezone: string;
  accountStatus: number;
}

export interface MetaCampaignConfig {
  name: string;
  objective: string;
  status: 'ACTIVE' | 'PAUSED';
  dailyBudget: number;         // in cents
  lifetimeBudget?: number;
  startTime?: string;
  endTime?: string;
}

export interface MetaAdSetConfig {
  name: string;
  campaignId: string;
  dailyBudget: number;
  targeting: MetaTargeting;
  optimizationGoal: string;
  bidStrategy: string;
  status: 'ACTIVE' | 'PAUSED';
}

export interface MetaTargeting {
  geoLocations?: { countries?: string[]; regions?: { key: string }[]; cities?: { key: string }[] };
  ageMin?: number;
  ageMax?: number;
  genders?: number[];
  interests?: { id: string; name: string }[];
  behaviors?: { id: string; name: string }[];
  customAudiences?: { id: string }[];
  excludedCustomAudiences?: { id: string }[];
  publisherPlatforms?: string[];
  devicePlatforms?: string[];
}

export interface MetaAdCreativeConfig {
  name: string;
  headline: string;
  primaryText: string;
  description?: string;
  callToAction: string;
  imageUrl?: string;
  imageHash?: string;
  linkUrl: string;
  pageId: string;
}

export interface MetaInsight {
  adId: string;
  date: string;
  impressions: number;
  reach: number;
  clicks: number;
  spend: number;
  actions?: { actionType: string; value: string }[];
  costPerAction?: { actionType: string; value: string }[];
  ctr: number;
  cpc: number;
  frequency: number;
}

export interface MetaConnection {
  adAccountId: string;
  accessToken: string;
  pageId: string;
}
