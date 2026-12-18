// Made-up enquiries with answers written in advance. The page always labels them as samples.
export const SAMPLES = [
  {
    id: 'clear', label: 'Clear enquiry',
    enquiry: 'Hi, I run sales at Wide World Importers. We have 18 sales reps and want our CRM cleaned and a pipeline dashboard live in six weeks. Our budget is 3 lakh rupees. Can we talk this week? Rohan',
    answer: {
      decision: 'qualified',
      reason: 'Rohan says what they need, when they need it and what they can spend. They also run the sales team.',
      proof: { need: 'want our CRM cleaned and a pipeline dashboard', budget: 'Our budget is 3 lakh rupees', authority: 'I run sales at Wide World Importers', timeline: 'live in six weeks' },
      missing: ['Which CRM do you use today?', 'Roughly how many records are in it?'],
      reply: 'Hi Rohan,\n\nThank you for the clear details. A clean CRM and a pipeline dashboard for 18 reps is something we can discuss this week.\n\nWhich CRM do you use today, and roughly how many records are in it? That will help us use the call well.\n\nRegards,\n[Your name]',
    },
  },
  {
    id: 'exploring', label: 'Only exploring',
    enquiry: 'Saw your dashboard examples. We may look at something like this one day, just exploring for now. Can you send some information? Ben, Fabrikam Tools',
    answer: {
      decision: 'nurture',
      reason: 'Ben is interested in dashboards but says they are only exploring. There is no budget or timeline yet.',
      proof: { need: 'We may look at something like this one day', budget: '', authority: '', timeline: '' },
      missing: ['What would you want the dashboard to show first?', 'How many people are in your sales team?'],
      reply: 'Hi Ben,\n\nThank you for getting in touch. I will send some information you can read in your own time.\n\nWhat would you want a dashboard to show you first? I can then pick the most useful examples.\n\nRegards,\n[Your name]',
    },
  },
  {
    id: 'unclear', label: 'Unclear message',
    enquiry: 'hello, any update on what we discussed? need it asap',
    answer: {
      decision: 'human',
      reason: 'The message refers to an earlier conversation and does not say what is needed. "Asap" is not a real timeline.',
      proof: { need: '', budget: '', authority: '', timeline: '' },
      missing: ['Who is this, and which company?', 'What did you discuss, and with whom?'],
      reply: 'Hello,\n\nThank you for following up. Could you tell me your name, your company and what you discussed with us? I will then pass this to the right person.\n\nRegards,\n[Your name]',
    },
  },
];
