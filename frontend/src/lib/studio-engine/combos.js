// Each array follows the plus-separated order on the Lucky 7 cards, pages 11–12.
// Each animation illustrates one component. A logged rep covers the whole combo.
export const comboSteps = {
  'EZ Push-Up + Clean + Squat': [
    {label: 'EZ push-up', exercise: 'Push-Up', note: 'Push-up pattern shown with hands on the floor.'},
    {label: 'Clean', exercise: 'EZ Bar Clean', note: 'Bar clean component, shown separately.'},
    {label: 'Squat', exercise: 'Dumbbell Squat', note: 'Squat pattern shown with dumbbells.'},
  ],
  'Dead Lift + Bent-Over Row': [
    {label: 'Dead lift', exercise: 'Dumbbell Deadlift', note: 'Deadlift pattern shown with dumbbells.'},
    {label: 'Bent-over row', exercise: 'Barbell Bent-Over Row', note: 'Row pattern shown with a straight bar.'},
  ],
  'Skull Crusher + Press + Crunch': [
    {label: 'Skull crusher', exercise: 'Lying EZ Bar Tricep Extension', note: 'Lying elbow extension shown with an EZ bar.'},
    {label: 'Press', exercise: 'Dumbbell Chest Press', note: 'Press pattern shown with dumbbells.'},
    {label: 'Crunch', exercise: 'Crunch', note: 'Trunk curl shown without a load.'},
  ],
  'Curl + Military Press + EZ Squat': [
    {label: 'Curl', exercise: 'Neutral EZ Bar Curl', note: 'Curl pattern shown with an EZ bar.'},
    {label: 'Military press', exercise: 'Dumbbell Shoulder Press', note: 'Overhead press pattern shown with dumbbells.'},
    {label: 'EZ squat', exercise: 'Dumbbell Squat', note: 'Squat pattern shown with dumbbells.'},
  ],
  'Delt Raise + Reverse Lunge': [
    {label: 'Delt raise', exercise: null, note: 'The worksheet names a delt raise and leaves the arm path unspecified.'},
    {label: 'Reverse lunge', exercise: 'Dumbbell Reverse Alternating Lunge', note: 'Reverse lunge pattern shown with dumbbells.'},
  ],
  'Upright Row + Calf Raise': [
    {label: 'Upright row', exercise: 'EZ Bar Upright Row', note: 'Upright row pattern shown with an EZ bar.'},
    {label: 'Calf raise', exercise: 'Standing Dumbbell Calf Raise', note: 'Standing calf raise shown with dumbbells.'},
  ],
};
