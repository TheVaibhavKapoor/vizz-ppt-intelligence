/** The two slides used to preview a style. */
export const SAMPLE = {
  title: 'Distribution performance review',
  slides: [
    { type: 'title', title: 'Distribution performance review', subtitle: 'Regional service levels and cost to serve' },
    {
      type: 'cards',
      title: 'Executive summary',
      items: [
        { title: 'Service', detail: 'On-time delivery improved in all three regions' },
        { title: 'Revenue', detail: 'North is the largest of the three regions' },
        { title: 'Priority', detail: 'Plan capacity from actual weekly order volumes' },
      ],
    },
    {
      type: 'exhibit',
      title: 'On-time delivery rose most in the East, up 10 points',
      kicker: 'Regional service levels',
      source: 'Illustrative operations data',
      panels: [
        { kind: 'dumbbell', title: 'On-time delivery by region', labels: ['East', 'North', 'West'], before: [82, 89, 92], after: [92, 94, 95], unit: '%' },
        { kind: 'databars', title: 'Latest operating metrics', rows: [['Region', 'On time', 'Cost per order'], ['East', '92%', '$4.90'], ['North', '94%', '$4.30'], ['West', '95%', '$4.10']] },
      ],
      insights: ['All three regions improved on-time delivery.', 'East still had the highest cost per order at $4.90.'],
    },
  ],
};
